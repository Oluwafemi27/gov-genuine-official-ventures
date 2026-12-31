// Azure wiring only. Business rules live in service.js.
const { app } = require('@azure/functions');
const { CosmosClient } = require('@azure/cosmos');
const { BlobServiceClient, generateBlobSASQueryParameters, BlobSASPermissions, StorageSharedKeyCredential } = require('@azure/storage-blob');
const { createRemoteJWKSet, jwtVerify } = require('jose');
const Sentry = require('@sentry/node');
const { createService } = require('./service');
const { isTransientAuthError, parseOrigins, corsHeaders, AUTH_UNAVAILABLE } = require('./http-util');

const env = process.env;
Sentry.init({ dsn: env.SENTRY_DSN, environment: env.SENTRY_ENVIRONMENT || 'production', tracesSampleRate: 0.1 });

let container;
const c = () => container || (container = new CosmosClient({ endpoint: env.COSMOS_ENDPOINT, key: env.COSMOS_KEY }).database(env.COSMOS_DATABASE || 'gov').container(env.COSMOS_CONTAINER || 'schools'));
const all = async (query, params = {}) => (await c().items.query({ query, parameters: Object.entries(params).map(([name, value]) => ({ name, value })) }).fetchAll()).resources;
const db = {
  async get(id) { try { return (await c().item(id, id).read()).resource || null; } catch (e) { if (e.code === 404) return null; throw e; } },
  async create(d) { await c().items.create(d); },
  async replace(d) { const { resource } = await c().item(d.id, d.id).replace(d, { accessCondition: { type: 'IfMatch', condition: d._etag } }); d._etag = resource._etag; },
  async upsert(d) { await c().items.upsert(d); },
  async remove(id) { try { await c().item(id, id).delete(); } catch (e) { if (e.code !== 404) throw e; } },
  // Keys come from service.js, never from the request.
  async find(where) { const keys = Object.keys(where); return all(`SELECT * FROM c WHERE ${keys.map((k) => `c.${k} = @${k}`).join(' AND ')}`, Object.fromEntries(keys.map((k) => [`@${k}`, where[k]]))); },
  // Atomic shared counter for rate limits. Documents carry a ttl and a window start, so stale ones reset even if TTL is off.
  async bump(key, windowMs) {
    const id = `rl_${require('crypto').createHash('sha256').update(key).digest('hex').slice(0, 40)}`, item = c().item(id, id), t = Date.now(), fresh = { id, type: 'ratelimit', count: 1, start: t, ttl: Math.ceil(windowMs / 1000) + 60 };
    for (let k = 0; k < 2; k++) {
      try {
        const { resource } = await item.patch([{ op: 'incr', path: '/count', value: 1 }]);
        if (t - resource.start > windowMs) { await item.replace(fresh); return 1; }
        return resource.count;
      } catch (e) {
        if (e.code !== 404) throw e;
        try { await c().items.create(fresh); return 1; } catch (e2) { if (e2.code !== 409) throw e2; }
      }
    }
    return 0;
  },
  async findByTeacher(uid) { return all('SELECT * FROM c WHERE c.type = "school" AND EXISTS(SELECT VALUE t FROM t IN c.state.team WHERE t.entraUserId = @u)', { '@u': uid }); },
};

function storage(name, isPrivate) {
  const conn = env.BLOB_STORAGE_CONNECTION_STRING, account = /AccountName=([^;]+)/.exec(conn || '')?.[1], key = /AccountKey=([^;]+)/.exec(conn || '')?.[1];
  if (!account || !key) throw new Error('Blob storage is not configured');
  const containerName = isPrivate ? env.PRIVATE_CONTAINER || 'gov-private' : env.BLOB_CONTAINER || 'gov-assets';
  const blob = BlobServiceClient.fromConnectionString(conn).getContainerClient(containerName).getBlockBlobClient(name);
  const sas = (permissions, extra = {}) => `${blob.url}?${generateBlobSASQueryParameters({ containerName, blobName: name, permissions: BlobSASPermissions.parse(permissions), expiresOn: new Date(Date.now() + 600000), ...extra }, new StorageSharedKeyCredential(account, key))}`;
  return { blob, sas };
}
const KINDS = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf' };
function sniff(h) {
  if (h.length >= 8 && h.subarray(0, 4).toString('hex') === '89504e47') return 'png';
  if (h.length >= 3 && h.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpeg';
  if (h.length >= 4 && h.subarray(0, 4).toString('latin1') === 'GIF8') return 'gif';
  if (h.length >= 12 && h.subarray(0, 4).toString('latin1') === 'RIFF' && h.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (h.length >= 4 && h.subarray(0, 4).toString('latin1') === '%PDF') return 'pdf';
  return '';
}
const containerClient = (isPrivate) => BlobServiceClient.fromConnectionString(env.BLOB_STORAGE_CONNECTION_STRING).getContainerClient(isPrivate ? env.PRIVATE_CONTAINER || 'gov-private' : env.BLOB_CONTAINER || 'gov-assets');
const blobs = {
  // Every upload lands in private pending/ first; it only reaches its real home after finalize() inspects it.
  async uploadUrl(name, contentType, isPrivate) {
    const { sas } = storage(`pending/${name}`, true), { blob } = storage(name, isPrivate), base = String(env.CDN_BASE_URL || '').replace(/\/$/, '');
    return { uploadUrl: sas('cw', { contentType }), name, publicUrl: isPrivate ? '' : base ? `${base}/${name}` : blob.url };
  },
  async finalize(name, { isPrivate, max, kinds }) {
    const pending = storage(`pending/${name}`, true), src = pending.blob, dst = storage(name, isPrivate).blob;
    const reject = async (m) => { await src.deleteIfExists(); throw Object.assign(new Error(m), { rejected: true }); };
    let props; try { props = await src.getProperties(); } catch (e) { if (e.statusCode === 404) throw Object.assign(new Error('Upload not found. Please try again.'), { rejected: true }); throw e; }
    if (props.contentLength > max) await reject('That file is too large');
    const kind = sniff(await src.downloadToBuffer(0, Math.min(16, props.contentLength)));
    if (!kind || !kinds.includes(kind)) await reject('That file is not a supported image or PDF');
    await dst.syncCopyFromURL(pending.sas('r'));
    await dst.setHTTPHeaders({ blobContentType: KINDS[kind] });
    await src.deleteIfExists();
  },
  async removePrefix(prefix, isPrivate) {
    if (!prefix || !prefix.endsWith('/') || prefix.length < 4) throw new Error('Refusing to delete an unsafe prefix');
    const cc = containerClient(isPrivate);
    for await (const b of cc.listBlobsFlat({ prefix })) await cc.deleteBlob(b.name);
  },
  async getPrefixBytes(prefix, isPrivate) {
    const cc = containerClient(isPrivate); let total = 0;
    for await (const b of cc.listBlobsFlat({ prefix })) total += Number(b.properties?.contentLength || 0);
    return total;
  },
  async getSize(name, isPrivate) {
    const props = await storage(name, isPrivate).blob.getProperties();
    return Number(props.contentLength || 0);
  },
  async remove(name, isPrivate) {
    if (!name || name.includes('..') || name.startsWith('/')) throw new Error('Unsafe file name');
    await storage(name, isPrivate).blob.deleteIfExists();
  },
  async readUrl(name) { return storage(name, true).sas('r'); },
};
const sms = env.TERMII_API_KEY ? async (to, text) => {
  const r = await fetch(`${env.TERMII_BASE_URL || 'https://api.ng.termii.com'}/api/sms/send`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ api_key: env.TERMII_API_KEY, from: env.TERMII_SENDER_ID, to, sms: text, type: 'plain', channel: 'dnd' }) });
  if (!r.ok) throw new Error(`SMS failed: ${r.status}`);
} : null;
const email = env.RESEND_API_KEY && env.EMAIL_FROM ? async ({ to, subject, text }) => {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`Resend email request failed: ${r.status}`);
} : null;
const ocr = env.OCR_ENDPOINT ? async ({ buffer, kind }) => {
  const r = await fetch(`${env.OCR_ENDPOINT.replace(/\/$/, '')}/ocr`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-ocr-key': env.OCR_KEY || '' }, body: JSON.stringify({ file: buffer.toString('base64'), kind }), signal: AbortSignal.timeout(110000) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || typeof out.text !== 'string') { const e = new Error(out.detail || 'The scan could not be read. Please try again.'); e.status = 502; e.expose = true; throw e; }
  return out.text;
} : null;
const didit = env.DIDIT_API_KEY && env.DIDIT_WORKFLOW_ID ? {
  async createSession(body) {
    const r = await fetch(env.DIDIT_BASE_URL || 'https://verification.didit.me/v3/session/', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': env.DIDIT_API_KEY }, body: JSON.stringify(body) });
    const x = await r.json().catch(() => ({}));
    if (!r.ok || !x.url || !x.session_id) { const e = new Error(x.detail || 'Didit session creation failed'); e.status = r.status >= 400 && r.status < 500 ? 400 : 502; e.expose = true; throw e; }
    return x;
  }
} : null;
const siteBox = () => BlobServiceClient.fromConnectionString(env.BLOB_STORAGE_CONNECTION_STRING).getContainerClient('$web');
const site = env.BLOB_STORAGE_CONNECTION_STRING ? {
  async read(n) { try { return (await siteBox().getBlockBlobClient(n).downloadToBuffer()).toString('utf8'); } catch (e) { if (e.statusCode === 404) return ''; throw e; } },
  async write(n, content, type) { await siteBox().getBlockBlobClient(n).upload(content, Buffer.byteLength(content), { blobHTTPHeaders: { blobContentType: `${type}; charset=utf-8`, blobCacheControl: 'public, max-age=300' } }); },
  async exists(n) { return siteBox().getBlockBlobClient(n).exists(); },
  async remove(n) { await siteBox().getBlockBlobClient(n).deleteIfExists(); }
} : null;
const origins = parseOrigins(env.APP_ORIGIN);
const seoOrigin = env.SITE_ORIGIN || origins[0];
const seo = site && seoOrigin ? require('./seo').createSeo({ db, site, origin: seoOrigin }) : null;
const service = createService({ db, env, sms, blobs, didit, seo, ocr, email });
let jwks, firebaseJwks;
const firebaseProject = () => env.FIREBASE_PROJECT_ID || env.FIREBASE_PROJECT;
// A cold instance has to download Google's signing keys before it can verify anyone. Give that fetch room and keep the keys cached.
const firebaseKeys = () => firebaseJwks || (firebaseJwks = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'), { timeoutDuration: 10000, cooldownDuration: 5000, cacheMaxAge: 6 * 3600 * 1000 }));
const unavailable = (cause) => Object.assign(new Error('Token verification is temporarily unavailable'), { authUnavailable: true, cause });
// Returns the user, null when the token is genuinely not valid, or throws { authUnavailable } when it could not be checked.
async function userFrom(request, log = () => {}) {
  const header = request.headers.get('authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7);
  // GOV's shipped browser client uses Firebase Auth. Verify its ID token against
  // Google's public keys and bind ownership to the stable Firebase uid.
  const projectId = firebaseProject();
  let transient = null;
  if (projectId) {
    try {
      const { payload } = await jwtVerify(token, firebaseKeys(), { issuer: `https://securetoken.google.com/${projectId}`, audience: projectId });
      const sub = String(payload.user_id || payload.sub || '');
      if (sub) return { sub, provider: 'firebase', email: payload.email };
    } catch (e) {
      if (isTransientAuthError(e)) transient = e;
      else log(`Firebase token rejected: ${e.code || e.name}${e.claim ? ` (${e.claim})` : ''}`);
    }
  }
  if (env.ENTRA_ISSUER && env.ENTRA_AUDIENCE && env.ENTRA_JWKS_URI) {
    jwks = jwks || createRemoteJWKSet(new URL(env.ENTRA_JWKS_URI), { timeoutDuration: 10000 });
    try { const { payload } = await jwtVerify(token, jwks, { issuer: env.ENTRA_ISSUER, audience: env.ENTRA_AUDIENCE }); const sub = String(payload.oid || payload.sub || ''); if (sub) return { sub, provider: 'entra', email: payload.email || payload.preferred_username || payload.upn }; }
    catch (e) { if (isTransientAuthError(e)) transient = transient || e; }
  }
  if (transient) throw unavailable(transient);
  return null;
}
// Fetch the signing keys and touch the database so the first real sign-in does not pay for both.
async function warm() {
  const jobs = [db.get('__warm__')];
  if (firebaseProject()) jobs.push(firebaseKeys()({ alg: 'RS256', kid: 'warm-up' }).catch(() => {}));
  await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 9000))]);
}
if (env.COSMOS_ENDPOINT) warm().catch(() => {});
app.http('health', { route: 'health', methods: ['GET', 'OPTIONS'], authLevel: 'anonymous', handler: async (request) => {
  const cors = corsHeaders(origins, request.headers.get('origin'));
  if (request.method === 'OPTIONS') return { status: 204, headers: cors };
  await warm();
  return { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors }, body: JSON.stringify({ ok: true }) };
} });
// Consumption-plan instances go cold after a few idle minutes; a light ping keeps the first sign-in of the day quick.
app.timer('keepWarm', { schedule: '0 */5 * * * *', handler: async () => { await warm(); } });
const paths = [...new Set(service.routes.map((r) => r.route))];
for (const route of paths) {
  const methods = service.routes.filter((r) => r.route === route).map((r) => r.method);
  app.http(route.replace(/[^a-z]+/gi, '_'), { route, methods: [...methods, 'OPTIONS'], authLevel: 'anonymous', handler: async (request, context) => {
    const cors = corsHeaders(origins, request.headers.get('origin'));
    if (request.method === 'OPTIONS') return { status: 204, headers: cors };
    let body = {}; if (request.method !== 'GET') { try { body = await request.json(); } catch { /* empty */ } }
    const ip = String(request.headers.get('x-azure-clientip') || request.headers.get('x-forwarded-for') || '').split(',')[0];
    let user = null, authDown = false;
    try { user = await userFrom(request, (m) => context.warn(m)); }
    catch (e) { if (!e.authUnavailable) throw e; authDown = true; context.warn(`Sign-in check unavailable: ${e.cause?.code || e.cause?.message || 'unknown'}`); Sentry.captureException(e.cause || e); }
    const out = await service.handle(request.method, route, { user, body, query: Object.fromEntries(request.query), params: request.params, ip });
    // The token could not be checked, so a "please sign in" answer would be wrong. Tell the client to retry.
    if (authDown && out.status === 401) return { status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '2', ...cors }, body: JSON.stringify(AUTH_UNAVAILABLE) };
    if (out.error) { Sentry.captureException(out.error); context.error(out.error); }
    return { status: out.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors }, body: JSON.stringify(out.body) };
  } });
}
const diditCanonical = (v) => {
  if (Array.isArray(v)) return v.map(diditCanonical);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, diditCanonical(v[k])]));
  if (typeof v === 'number' && Number.isInteger(v)) return v;
  return v;
};
const diditSignature = (body, secret) => require('crypto').createHmac('sha256', secret).update(JSON.stringify(diditCanonical(body))).digest('hex');
const safeDiditSignatureEqual = (provided, expected) => {
  const a = Buffer.from(String(provided || ''), 'utf8'), b = Buffer.from(expected, 'utf8');
  return a.length === b.length && require('crypto').timingSafeEqual(a, b);
};
app.http('diditWebhook', { route: 'webhooks/didit', methods: ['POST'], authLevel: 'anonymous', handler: async (request, context) => {
  try {
    if (!env.DIDIT_WEBHOOK_SECRET) return { status: 503 };
    const raw = await request.text(), body = JSON.parse(raw), timestamp = Number(request.headers.get('x-timestamp'));
    if (!Number.isFinite(timestamp) || Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300) return { status: 401 };
    const expected = diditSignature(body, env.DIDIT_WEBHOOK_SECRET);
    const valid = [request.headers.get('x-signature-v2'), request.headers.get('x-signature-v2-previous')].filter(Boolean).some((sig) => safeDiditSignatureEqual(sig, expected));
    if (!valid) return { status: 401 };
    return { status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(await service.handleDiditWebhook(body)) };
  } catch (e) {
    context.error(e);
    return { status: e.status || 400 };
  }
  }
});
app.http('paystackSchoolWebhook', { route: 'paystack/webhook/{schoolId}', methods: ['POST'], authLevel: 'anonymous', handler: async (request, context) => {
  try { return { status: await service.schoolWebhook(request.params.schoolId, await request.text(), request.headers.get('x-paystack-signature') || '') }; } catch (e) { context.error(e); return { status: 400 }; }
} });
