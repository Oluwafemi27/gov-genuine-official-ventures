const { app } = require('@azure/functions');
const { CosmosClient } = require('@azure/cosmos');
const { BlobServiceClient, generateBlobSASQueryParameters, BlobSASPermissions, StorageSharedKeyCredential } = require('@azure/storage-blob');
const { createRemoteJWKSet, jwtVerify } = require('jose');
const Sentry = require('@sentry/node');
const crypto = require('crypto');

Sentry.init({ dsn: process.env.SENTRY_DSN, environment: process.env.SENTRY_ENVIRONMENT || 'production', tracesSampleRate: 0.1 });
const json = (body, status = 200, extra = {}) => ({ status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra }, body: JSON.stringify(body) });
const configuredOrigin = String(process.env.APP_ORIGIN || '').trim();
const cors = { 'access-control-allow-origin': configuredOrigin || 'null', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS', 'vary': 'Origin' };
const withCors = (response) => ({ ...response, headers: { ...response.headers, ...cors } });
const readBody = async (request) => { try { return await request.json(); } catch { return {}; } };
const safeId = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 96);
const schoolIdFrom = (state) => safeId(state?.u?.schoolId || state?.u?.biz || state?.schoolId);
const now = () => new Date().toISOString();

let cosmos;
function getContainer() {
  if (!cosmos) {
    if (!process.env.COSMOS_ENDPOINT || !process.env.COSMOS_KEY) throw new Error('Cosmos DB is not configured');
    cosmos = new CosmosClient({ endpoint: process.env.COSMOS_ENDPOINT, key: process.env.COSMOS_KEY, retryOptions: { maxRetryAttemptsOnRateLimitedRequests: 9, maxWaitTimeInSeconds: 30 } })
      .database(process.env.COSMOS_DATABASE || 'gov').container(process.env.COSMOS_CONTAINER || 'schools');
  }
  return cosmos;
}
let entraJwks;
function entraConfig() {
  const issuer = String(process.env.ENTRA_ISSUER || '').trim();
  const audience = String(process.env.ENTRA_AUDIENCE || process.env.ENTRA_CLIENT_ID || '').trim();
  const jwksUri = String(process.env.ENTRA_JWKS_URI || '').trim();
  if (!issuer || !audience || !jwksUri) throw Object.assign(new Error('Entra authentication is not configured'), { statusCode: 503 });
  return { issuer, audience, jwksUri };
}
async function auth(request, required = true) {
  const header = request.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) { if (required) throw Object.assign(new Error('Authentication required'), { statusCode: 401 }); return null; }
  const { issuer, audience, jwksUri } = entraConfig();
  if (!entraJwks || entraJwks._uri !== jwksUri) { entraJwks = createRemoteJWKSet(new URL(jwksUri)); entraJwks._uri = jwksUri; }
  try {
    const { payload } = await jwtVerify(header.slice(7), entraJwks, { issuer, audience });
    const id = String(payload.oid || payload.sub || '').trim();
    if (!id) throw new Error('Token has no stable user identifier');
    return { ...payload, sub: id };
  } catch (error) {
    throw Object.assign(new Error('Invalid authentication token'), { statusCode: 401, cause: error });
  }
}
function ownerAllowed(userId) { return String(process.env.ENTRA_OWNER_USER_IDS || '').split(',').map(x => x.trim()).filter(Boolean).includes(String(userId)); }
function memberIds(record) {
  const state = record?.state || {}, team = Array.isArray(state.team) ? state.team : [];
  return new Set([record?.ownerId, state?.u?.entraUserId, ...(state?.u?.teamMemberIds || []), ...team.flatMap(m => [m.entraUserId, m.userId]).filter(Boolean)]);
}
function canAccess(record, userId) { return Boolean(record && memberIds(record).has(String(userId))); }
async function loadRecord(id) { try { return (await getContainer().item(id, id).read()).resource; } catch (e) { if (e.code === 404 || e.statusCode === 404) return null; throw e; } }
async function loadSchool(id, userId) { const record = await loadRecord(id); if (record && !canAccess(record, userId)) throw Object.assign(new Error('Forbidden'), { statusCode: 403 }); return record; }
async function upsertDoc(doc) { return getContainer().items.upsert(doc).then(x => x.resource); }
async function saveSchool(id, state, userId) {
  const existing = await loadRecord(id);
  if (existing && !canAccess(existing, userId)) throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
  const normalized = { ...state, u: { ...(state.u || {}), schoolId: state?.u?.schoolId || id, entraUserId: state?.u?.entraUserId || userId } };
  const maxStateBytes = Number(process.env.MAX_STATE_BYTES || 1800000);
  const stateBytes = Buffer.byteLength(JSON.stringify(normalized), 'utf8');
  if (stateBytes > maxStateBytes) throw Object.assign(new Error('This school record is too large to save. Archive or remove older reports and try again.'), { statusCode: 413 });
  return upsertDoc({ id, type: 'school', ownerId: existing?.ownerId || userId, updatedAt: now(), version: (existing?.version || 0) + 1, state: normalized });
}
function paymentPin() { return String(crypto.randomInt(1000000000, 9999999999)); }
function paymentToken() { return crypto.randomBytes(24).toString('hex'); }

app.http('state', { methods: ['GET', 'PUT', 'OPTIONS'], authLevel: 'anonymous', route: 'state', handler: async (request, context) => {
  if (request.method === 'OPTIONS') return withCors(json({}, 204));
  try {
    const user = await auth(request);
    if (request.method === 'PUT') {
      const state = await readBody(request), id = schoolIdFrom(state);
      if (!id) return withCors(json({ error: 'A school identifier is required' }, 400));
      const record = await saveSchool(id, state, user.sub);
      return withCors(json({ state: record.state, version: record.version }));
    }
    const id = safeId(request.query.get('schoolId')); if (!id) return withCors(json({ error: 'A school identifier is required' }, 400));
    const record = await loadSchool(id, user.sub); return withCors(json({ state: record?.state || null, version: record?.version || 0 }));
  } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, error.statusCode || 500)); }
} });

app.http('publicSchool', { methods: ['GET', 'OPTIONS'], authLevel: 'anonymous', route: 'public/school', handler: async (request, context) => {
  if (request.method === 'OPTIONS') return withCors(json({}, 204));
  try {
    const id = safeId(request.query.get('schoolId')); if (!id) return withCors(json({ error: 'A school identifier is required' }, 400));
    const record = await loadRecord(id); if (!record) return withCors(json({ state: null }, 200));
    const state = record.state || {}, safeState = { ...state, u: { ...(state.u || {}) } };
    for (const key of ['nin', 'bvn', 'phone', 'pmail', 'sig', 'stampImg', 'teamMemberIds', 'entraUserId']) delete safeState.u[key];
    safeState.classes = (state.classes || []).filter(c => c.pub).map(c => { const copy = { ...c }; for (const key of ['parent', 'sc', 'cm', 'aff', 'skill', 'height', 'weight', 'att', 'bill', 'readiness', 'promoted']) delete copy[key]; return copy; });
    safeState.team = (state.team || []).filter(m => m.joined).map(m => ({ n: m.n, sub: m.sub, bio: m.bio, pic: m.pic, joined: m.joined }));
    return withCors(json({ state: safeState, version: record.version }));
  } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, 500)); }
} });

app.http('publicResult', { methods: ['GET', 'OPTIONS'], authLevel: 'anonymous', route: 'public/result', handler: async (request, context) => {
  if (request.method === 'OPTIONS') return withCors(json({}, 204));
  try {
    const schoolId = safeId(request.query.get('schoolId')), name = String(request.query.get('student') || '').trim(), pin = String(request.query.get('pin') || '').replace(/\D/g, '');
    if (!schoolId || !name || pin.length !== 10) return withCors(json({ error: 'Student name and a 10-digit PIN are required' }, 400));
    const school = await loadRecord(schoolId); if (!school) return withCors(json({ error: 'School not found' }, 404));
    const state = school.state || {};
    const match = (state.classes || []).flatMap(c => (c.pub ? c.stu.map((student, index) => ({ c, student, index })) : [])).find(x => x.student.trim().toLowerCase() === name.toLowerCase());
    if (!match) return withCors(json({ error: 'No published result matches that name' }, 404));
    const { resources } = await getContainer().items.query({ query: 'SELECT TOP 1 * FROM c WHERE c.type = "payment" AND c.schoolId = @schoolId AND c.studentId = @studentId AND c.status = "paid" AND c.pin = @pin', parameters: [{ name: '@schoolId', value: schoolId }, { name: '@studentId', value: `${match.c.n}:${match.student}` }, { name: '@pin', value: pin }] }).fetchAll();
    if (!resources[0]) return withCors(json({ error: 'No paid access matches that student and PIN' }, 403));
    const safeClass = { ...match.c };
    for (const key of ['parent', 'adm', 'age', 'sex', 'att', 'aff', 'skill', 'height', 'weight', 'bill', 'readiness', 'promoted', 'cm', 'sc']) delete safeClass[key];
    safeClass.stu = [match.student];
    safeClass.sc = match.c.sc ? [match.c.sc[match.index] || {}] : [];
    return withCors(json({ state: { u: { ...(state.u || {}), nin: undefined, bvn: undefined, phone: undefined, pmail: undefined, sig: undefined, stampImg: undefined }, classes: [safeClass] }, studentIndex: 0 }));
  } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, 500)); }
} });

app.http('admin', { methods: ['GET', 'OPTIONS'], authLevel: 'anonymous', route: 'admin/overview', handler: async (request, context) => {
  if (request.method === 'OPTIONS') return withCors(json({}, 204));
  try {
    const user = await auth(request); if (!ownerAllowed(user.sub)) return withCors(json({ error: 'Owner access required' }, 403));
    const { resources } = await getContainer().items.query('SELECT c.id, c.ownerId, c.updatedAt, c.version, c.state.u.biz AS school, ARRAY_LENGTH(c.state.classes) AS classes FROM c WHERE c.type = "school"').fetchAll();
    return withCors(json({ schools: resources }));
  } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, error.statusCode || 500)); }
} });

app.http('payment', { methods: ['POST', 'OPTIONS'], authLevel: 'anonymous', route: 'payments/initialize', handler: async (request, context) => {
  if (request.method === 'OPTIONS') return withCors(json({}, 204));
  try {
    const user = await auth(request, false), body = await readBody(request), amount = Number(body.amount), schoolId = safeId(body.schoolId), studentId = String(body.studentId || '').trim();
    if (!Number.isFinite(amount) || amount <= 0 || !schoolId || !studentId) return withCors(json({ error: 'Invalid payment details' }, 400));
    if (!process.env.PAYSTACK_SECRET_KEY) throw new Error('Paystack is not configured');
    const reference = `gov_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const record = { id: `payment_${safeId(reference)}`, type: 'payment', reference, status: 'pending', amount: Math.round(amount * 100), schoolId, studentId, userId: user?.sub || null, email: body.email || 'parent@govhub.ng', createdAt: now(), updatedAt: now() };
    await upsertDoc(record);
    const response = await fetch('https://api.paystack.co/transaction/initialize', { method: 'POST', headers: { authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ email: record.email, amount: record.amount, currency: process.env.PAYSTACK_CURRENCY || 'NGN', reference, callback_url: `${configuredOrigin}/#pins`, metadata: { schoolId, studentId, userId: record.userId } }) });
    const result = await response.json(); if (!response.ok || !result.status) return withCors(json({ error: result.message || 'Payment initialization failed' }, 502));
    await upsertDoc({ ...record, authorizationUrl: result.data.authorization_url, accessCode: result.data.access_code, updatedAt: now() });
    return withCors(json({ authorizationUrl: result.data.authorization_url, reference }));
  } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, error.statusCode || 500)); }
} });

app.http('paymentVerify', { methods: ['GET', 'OPTIONS'], authLevel: 'anonymous', route: 'payments/verify', handler: async (request, context) => {
  if (request.method === 'OPTIONS') return withCors(json({}, 204));
  try {
    const reference = String(request.query.get('reference') || '').trim(); if (!reference) return withCors(json({ error: 'Reference is required' }, 400));
    const record = await loadRecord(`payment_${safeId(reference)}`); if (!record || record.type !== 'payment') return withCors(json({ status: 'unknown' }, 404));
    return withCors(json({ status: record.status, reference: record.reference, pin: record.status === 'paid' ? record.pin : undefined, accessToken: record.status === 'paid' ? record.accessToken : undefined }));
  } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, 500)); }
} });

app.http('paystackWebhook', { methods: ['POST'], authLevel: 'anonymous', route: 'paystack/webhook', handler: async (request, context) => {
  try {
    if (!process.env.PAYSTACK_SECRET_KEY) return { status: 503, body: 'webhook not configured' };
    const raw = await request.text(), signature = request.headers.get('x-paystack-signature') || '', expected = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY || '').update(raw).digest('hex');
    if (!signature || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return { status: 401, body: 'invalid signature' };
    const event = JSON.parse(raw); context.log(`Paystack event ${event.event}`);
    if (event.event === 'charge.success' && event.data?.reference) {
      const existing = await loadRecord(`payment_${safeId(event.data.reference)}`);
      if (existing && existing.status !== 'paid') await upsertDoc({ ...existing, status: 'paid', paidAt: now(), updatedAt: now(), pin: paymentPin(), accessToken: paymentToken(), gateway: event.data.gateway, channel: event.data.channel });
    }
    return { status: 200, body: 'ok' };
  } catch (error) { Sentry.captureException(error); context.error(error); return { status: 400, body: 'invalid webhook' }; }
} });

app.http('assetUpload', { methods: ['POST', 'OPTIONS'], authLevel: 'anonymous', route: 'assets/upload-url', handler: async (request, context) => {
  if (request.method === 'OPTIONS') return withCors(json({}, 204));
  try {
    const user = await auth(request), body = await readBody(request), { filename, contentType } = body;
    const maxBytes = Number(process.env.MAX_UPLOAD_BYTES || 10 * 1024 * 1024);
    const declaredBytes = Number(body.size || 0);
    if (!filename || !contentType || !/^image\/(png|jpeg|webp|gif)$/.test(contentType)) return withCors(json({ error: 'Only PNG, JPG, WEBP, and GIF uploads are supported' }, 400));
    if (declaredBytes && (!Number.isSafeInteger(declaredBytes) || declaredBytes > maxBytes)) return withCors(json({ error: `Files must be ${Math.floor(maxBytes / 1048576)} MB or smaller` }, 413));
    const connection = process.env.BLOB_STORAGE_CONNECTION_STRING; if (!connection) throw new Error('Blob storage is not configured');
    const service = BlobServiceClient.fromConnectionString(connection), containerName = process.env.BLOB_CONTAINER || 'gov-assets', container = service.getContainerClient(containerName); await container.createIfNotExists();
    const account = /AccountName=([^;]+)/.exec(connection)?.[1], key = /AccountKey=([^;]+)/.exec(connection)?.[1]; if (!account || !key) throw new Error('Blob connection string is invalid');
    const requestedSchoolId = safeId(body.schoolId);
    if (requestedSchoolId) {
      const school = await loadRecord(requestedSchoolId);
      if (!school || !canAccess(school, user.sub)) return withCors(json({ error: 'You cannot upload to this school' }, 403));
    }
    const schoolId = requestedSchoolId || safeId(user.sub), date = new Date(), year = date.getUTCFullYear(), month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const safeName = `${schoolId}/${year}/${month}/${crypto.randomUUID()}-${safeId(filename)}`, blob = container.getBlockBlobClient(safeName), expiresOn = new Date(Date.now() + 10 * 60 * 1000), credential = new StorageSharedKeyCredential(account, key);
    const sas = generateBlobSASQueryParameters({ containerName, blobName: safeName, permissions: BlobSASPermissions.parse('cw'), expiresOn, contentType }, credential).toString();
    const base = String(process.env.CDN_BASE_URL || '').replace(/\/$/, ''); return withCors(json({ uploadUrl: `${blob.url}?${sas}`, publicUrl: base ? `${base}/${safeName}` : blob.url, maxBytes }));
  } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, error.statusCode || 500)); }
} });
