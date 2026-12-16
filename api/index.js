const { app } = require('@azure/functions');
const { CosmosClient } = require('@azure/cosmos');
const { BlobServiceClient, generateBlobSASQueryParameters, BlobSASPermissions, StorageSharedKeyCredential } = require('@azure/storage-blob');
const { verifyToken, createClerkClient } = require('@clerk/backend');
const Sentry = require('@sentry/node');
const crypto = require('crypto');

Sentry.init({ dsn: process.env.SENTRY_DSN, environment: process.env.SENTRY_ENVIRONMENT || 'production', tracesSampleRate: 0.1 });
const json = (body, status = 200, extra = {}) => ({ status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra }, body: JSON.stringify(body) });
const cors = { 'access-control-allow-origin': process.env.APP_ORIGIN || '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS' };
const withCors = (r) => ({ ...r, headers: { ...r.headers, ...cors } });
const readBody = async (request) => { try { return await request.json(); } catch { return {}; } };

let cosmos;
function getContainer() {
  if (!cosmos) {
    if (!process.env.COSMOS_ENDPOINT || !process.env.COSMOS_KEY) throw new Error('Cosmos DB is not configured');
    cosmos = new CosmosClient({ endpoint: process.env.COSMOS_ENDPOINT, key: process.env.COSMOS_KEY })
      .database(process.env.COSMOS_DATABASE || 'gov').container(process.env.COSMOS_CONTAINER || 'schools');
  }
  return cosmos;
}
const safeId = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 96);
const schoolIdFrom = (state) => safeId(state?.u?.schoolId || state?.u?.biz || state?.schoolId);

async function auth(request, required = true) {
  const header = request.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) { if (required) throw Object.assign(new Error('Authentication required'), { statusCode: 401 }); return null; }
  const payload = await verifyToken(header.slice(7), { secretKey: process.env.CLERK_SECRET_KEY });
  return payload;
}
function ownerAllowed(userId) {
  return String(process.env.CLERK_OWNER_USER_IDS || '').split(',').map(x => x.trim()).filter(Boolean).includes(userId);
}

async function loadSchool(id) {
  try { return (await getContainer().item(id, id).read()).resource; }
  catch (e) { if (e.code === 404) return null; throw e; }
}
async function saveSchool(id, state, userId) {
  const existing = await loadSchool(id);
  const doc = { id, type: 'school', ownerId: existing?.ownerId || userId, updatedAt: new Date().toISOString(), version: (existing?.version || 0) + 1, state };
  return getContainer().items.upsert(doc).then(x => x.resource);
}

app.http('state', {
  methods: ['GET', 'PUT', 'OPTIONS'], authLevel: 'anonymous', route: 'state',
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') return withCors(json({}, 204));
    try {
      const user = await auth(request);
      const state = request.method === 'PUT' ? await readBody(request) : null;
      const id = safeId(state?.u?.schoolId || request.query.get('schoolId') || user?.sub);
      if (!id) return withCors(json({ error: 'A school identifier is required' }, 400));
      const record = request.method === 'PUT' ? await saveSchool(id, state, user.sub) : await loadSchool(id);
      if (!record) return withCors(json({ state: null }, 200));
      if (record.ownerId !== user.sub && !state?.u?.teamMemberIds?.includes(user.sub)) return withCors(json({ error: 'Forbidden' }, 403));
      return withCors(json({ state: record.state, version: record.version }));
    } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, error.statusCode || 500)); }
  }
});

app.http('admin', {
  methods: ['GET', 'OPTIONS'], authLevel: 'anonymous', route: 'admin/overview',
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') return withCors(json({}, 204));
    try {
      const user = await auth(request);
      if (!ownerAllowed(user.sub)) return withCors(json({ error: 'Owner access required' }, 403));
      const { resources } = await getContainer().items.query('SELECT c.id, c.ownerId, c.updatedAt, c.version, c.state.u.biz AS school, ARRAY_LENGTH(c.state.classes) AS classes FROM c WHERE c.type = "school"').fetchAll();
      return withCors(json({ schools: resources }));
    } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, error.statusCode || 500)); }
  }
});

app.http('payment', {
  methods: ['POST', 'OPTIONS'], authLevel: 'anonymous', route: 'payments/initialize',
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') return withCors(json({}, 204));
    try {
      const user = await auth(request, false); const body = await readBody(request);
      const amount = Number(body.amount); if (!Number.isFinite(amount) || amount <= 0) return withCors(json({ error: 'Invalid amount' }, 400));
      const reference = `gov_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const response = await fetch('https://api.paystack.co/transaction/initialize', { method: 'POST', headers: { authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ email: body.email || 'parent@govhub.ng', amount: Math.round(amount * 100), currency: process.env.PAYSTACK_CURRENCY || 'NGN', reference, callback_url: body.callbackUrl || `${process.env.APP_ORIGIN || ''}/#school-result`, metadata: { schoolId: safeId(body.schoolId), studentId: String(body.studentId || ''), userId: user?.sub || null } }) });
      const result = await response.json(); if (!response.ok || !result.status) return withCors(json({ error: result.message || 'Payment initialization failed' }, 502));
      return withCors(json({ authorizationUrl: result.data.authorization_url, accessCode: result.data.access_code, reference }));
    } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, 500)); }
  }
});

app.http('paystackWebhook', {
  methods: ['POST'], authLevel: 'anonymous', route: 'paystack/webhook',
  handler: async (request, context) => {
    try {
      const raw = await request.text(); const signature = request.headers.get('x-paystack-signature') || '';
      const expected = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY || '').update(raw).digest('hex');
      if (!signature || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return { status: 401, body: 'invalid signature' };
      const event = JSON.parse(raw); context.log(`Paystack event ${event.event}`);
      if (event.event === 'charge.success') { /* Payment records are finalized by the client after webhook-confirmed status. */ }
      return { status: 200, body: 'ok' };
    } catch (error) { Sentry.captureException(error); context.error(error); return { status: 400, body: 'invalid webhook' }; }
  }
});

app.http('assetUpload', {
  methods: ['POST', 'OPTIONS'], authLevel: 'anonymous', route: 'assets/upload-url',
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') return withCors(json({}, 204));
    try {
      const user = await auth(request); const { filename, contentType } = await readBody(request);
      if (!filename || !contentType) return withCors(json({ error: 'filename and contentType are required' }, 400));
      const connection = process.env.BLOB_STORAGE_CONNECTION_STRING;
      if (!connection) throw new Error('Blob storage is not configured');
      const service = BlobServiceClient.fromConnectionString(connection); const containerName = process.env.BLOB_CONTAINER || 'gov-assets';
      const container = service.getContainerClient(containerName); await container.createIfNotExists();
      const safeName = `${safeId(user.sub)}/${crypto.randomUUID()}-${safeId(filename)}`; const blob = container.getBlockBlobClient(safeName);
      const expiresOn = new Date(Date.now() + 10 * 60 * 1000); const account = /AccountName=([^;]+)/.exec(connection)?.[1]; const key = /AccountKey=([^;]+)/.exec(connection)?.[1];
      const credential = new StorageSharedKeyCredential(account, key); const sas = generateBlobSASQueryParameters({ containerName, blobName: safeName, permissions: BlobSASPermissions.parse('cw'), expiresOn, contentType }, credential).toString();
      const base = process.env.CDN_BASE_URL || blob.url.split(`/${containerName}`)[0];
      return withCors(json({ uploadUrl: `${blob.url}?${sas}`, publicUrl: `${base}/${containerName}/${safeName}` }));
    } catch (error) { Sentry.captureException(error); context.error(error); return withCors(json({ error: error.message }, error.statusCode || 500)); }
  }
});
