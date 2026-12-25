const test = require('node:test');
const assert = require('node:assert');
const { isTransientAuthError, parseOrigins, corsHeaders } = require('../api/http-util');

test('token failures that are the key download failing are retryable; bad tokens are not', () => {
  for (const code of ['ERR_JWKS_TIMEOUT', 'ERR_JOSE_GENERIC']) assert.ok(isTransientAuthError({ code }));
  assert.ok(isTransientAuthError(new TypeError('fetch failed')));
  for (const code of ['ERR_JWT_EXPIRED', 'ERR_JWS_SIGNATURE_VERIFICATION_FAILED', 'ERR_JWT_CLAIM_VALIDATION_FAILED', 'ERR_JWS_INVALID', 'ERR_JWKS_NO_MATCHING_KEY']) assert.ok(!isTransientAuthError({ code }), code);
});

test('APP_ORIGIN accepts several origins and ignores trailing slashes', () => {
  assert.deepStrictEqual(parseOrigins('https://gov.ng/, https://www.gov.ng ,https://gov.ng'), ['https://gov.ng', 'https://www.gov.ng']);
  assert.deepStrictEqual(parseOrigins(''), []);
});

test('CORS reflects only configured origins', () => {
  const o = parseOrigins('https://gov.ng,https://www.gov.ng');
  assert.strictEqual(corsHeaders(o, 'https://www.gov.ng')['access-control-allow-origin'], 'https://www.gov.ng');
  assert.strictEqual(corsHeaders(o, 'https://evil.example')['access-control-allow-origin'], undefined);
  assert.strictEqual(corsHeaders(o, null)['access-control-allow-origin'], 'https://gov.ng');
  assert.strictEqual(corsHeaders([], 'https://gov.ng')['access-control-allow-origin'], 'null');
  assert.match(corsHeaders(o, 'https://gov.ng').vary, /Origin/);
});
