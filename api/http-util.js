// Small pure helpers for api/index.js, kept separate so they can be tested without Azure packages.

// jose error codes that mean "we could not check the token" rather than "the token is bad".
const TRANSIENT_JOSE = new Set(['ERR_JWKS_TIMEOUT', 'ERR_JOSE_GENERIC']);

// A failed key download (timeout, DNS, 5xx from Google) has no jose code or a generic one.
// An expired, forged, wrong-audience or malformed token always carries a specific code.
function isTransientAuthError(e) {
  return !e || !e.code || TRANSIENT_JOSE.has(e.code);
}

// APP_ORIGIN may hold several origins separated by commas or spaces. Trailing slashes are ignored
// because browsers never send them, and a stray one is the most common reason CORS silently fails.
function parseOrigins(value) {
  return [...new Set(String(value || '').split(/[\s,]+/).map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean))];
}

function corsHeaders(origins, requestOrigin) {
  const headers = { 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, PUT, POST, DELETE, OPTIONS', 'access-control-max-age': '600', vary: 'Origin' };
  if (!origins.length) headers['access-control-allow-origin'] = 'null';
  else if (!requestOrigin) headers['access-control-allow-origin'] = origins[0];
  else if ((origins.includes(String(requestOrigin).replace(/\/+$/, '')) || /^https:\/\/[a-z0-9-]+\.privateschools\.tech$/.test(String(requestOrigin).replace(/\/+$/, '')))) headers['access-control-allow-origin'] = requestOrigin;
  // A request from any other origin gets no allow-origin header, so the browser refuses it.
  return headers;
}

const AUTH_UNAVAILABLE = { error: 'Sign-in is starting up. Please try again in a moment.', code: 'auth_unavailable' };

module.exports = { isTransientAuthError, parseOrigins, corsHeaders, AUTH_UNAVAILABLE };
