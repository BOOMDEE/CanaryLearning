import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('./index.ts', import.meta.url), 'utf8');

function section(start, end) {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, `missing ${start}`);
  const to = end ? source.indexOf(end, from) : source.length;
  assert.notEqual(to, -1, `missing ${end}`);
  return source.slice(from, to);
}

test('VoidID callback preserves an existing session cookie', () => {
  const callback = section('async function handleVoidIdCallback', 'async function handleOidcBinding');
  assert.match(callback, /const hadSessionCookie = Boolean\(readCookie\(request, SESSION_COOKIE\)\)/u);
  assert.match(callback, /if \(!hadSessionCookie\) headers\.append\('Set-Cookie', secureCookie\(SESSION_COOKIE/u);
  assert.doesNotMatch(callback, /expiredCookie\(SESSION_COOKIE\)/u);
});

test('GitHub re-auth preserves an existing session cookie for OIDC binding', () => {
  const callback = section('async function handleOAuthCallback', 'async function handleLogout');
  assert.match(callback, /const currentSessionUser = await authenticatedUser\(request, env\)/u);
  assert.match(callback, /currentSessionUser\.github_id !== githubId/u);
  assert.match(callback, /isBindingReauth && currentSessionUser \? currentSessionUser/u);
  assert.match(callback, /const sessionToken = currentSessionUser \? null : randomToken\(\)/u);
  assert.match(callback, /if \(sessionToken\) headers\.append\('Set-Cookie', secureCookie\(SESSION_COOKIE/u);
  assert.doesNotMatch(callback, /expiredCookie\(SESSION_COOKIE\)/u);
});

test('OIDC binding cancel and confirm never revoke sessions', () => {
  const binding = section('async function handleOidcBinding', 'async function handleOAuthStart');
  assert.doesNotMatch(binding, /DELETE FROM sessions/u);
  assert.doesNotMatch(binding, /expiredCookie\(SESSION_COOKIE\)/u);
  assert.match(binding, /action === 'cancel'/u);
  assert.match(binding, /INSERT INTO oidc_identities/u);
});

test('logout is the only flow that intentionally clears the current session cookie', () => {
  const logout = section('async function handleLogout', 'class PayloadTooLargeError');
  assert.match(logout, /DELETE FROM sessions WHERE token_hash/u);
  assert.match(logout, /expiredCookie\(SESSION_COOKIE\)/u);
});

test('VoidID validates the signed ID token before using its subject', () => {
  const sourceSection = section('function decodeBase64UrlJson', 'async function handleVoidIdStart');
  assert.match(sourceSection, /header\.alg !== 'RS256'/u);
  assert.match(sourceSection, /crypto\.subtle\.importKey\('jwk'/u);
  assert.match(sourceSection, /crypto\.subtle\.verify/u);
  assert.match(sourceSection, /claims\.iss !== issuer/u);
  assert.match(sourceSection, /audience === clientId/u);
  assert.match(sourceSection, /claims\.exp <= Math\.floor\(Date\.now\(\) \/ 1000\)/u);
});

test('VoidID discovery and authorization use exact issuer metadata and email scope', () => {
  const discovery = section('async function voidIdDiscovery', 'function decodeBase64UrlJson');
  const start = section('async function handleVoidIdStart', 'async function handleVoidIdCallback');
  assert.match(discovery, /payload\.issuer !== issuer/u);
  assert.match(discovery, /payload\.jwks_uri/u);
  assert.match(start, /scope', 'openid profile email'/u);
  assert.match(start, /redirect_uri', new URL\('\/api\/auth\/voidid\/callback'/u);
  assert.match(start, /code_challenge_method', 'S256'/u);
});

test('VoidID callback requires ID-token and userinfo subjects to match', () => {
  const callback = section('async function handleVoidIdCallback', 'async function handleOidcBinding');
  assert.match(callback, /verifyVoidIdIdToken\(tokenPayload\.id_token, discovery, env\)/u);
  assert.match(callback, /profile\.sub !== verifiedSubject/u);
});

test('VoidID callback uses the confidential-client Basic token request', () => {
  const callback = section('async function handleVoidIdCallback', 'async function handleOidcBinding');
  assert.match(callback, /fetch\(discovery\.token_endpoint, createVoidIdTokenRequest\(/u);
  assert.match(callback, /env\.VOIDID_CLIENT_ID!\.trim\(\)/u);
  assert.match(callback, /env\.VOIDID_CLIENT_SECRET!\.trim\(\)/u);
  assert.match(callback, /verifier,/u);
  assert.doesNotMatch(callback, /client_secret:/u);
});

test('auth status requires complete VoidID configuration and fails closed on discovery errors', () => {
  const status = section("case 'GET /api/auth/status':", "case 'GET /api/session':");
  assert.match(status, /voidIdConfigured\(env\) && \(await voidIdDiscovery\(env\)\) !== null/u);
  assert.match(status, /catch \{ voididAvailable = false; \}/u);
  assert.match(status, /githubAvailable: oauthConfigured\(env\)/u);
});

test('VoidID health uses bounded server-side discovery and validates issuer and HTTPS endpoints', () => {
  const discovery = section('async function voidIdDiscovery', 'function decodeBase64UrlJson');
  assert.match(discovery, /\.well-known\/openid-configuration/u);
  assert.match(discovery, /AbortSignal\.timeout\(5_000\)/u);
  assert.match(discovery, /payload\.issuer !== issuer/u);
  assert.match(discovery, /isSecureOidcEndpoint\(payload\.authorization_endpoint\)/u);
  assert.match(discovery, /isSecureOidcEndpoint\(payload\.token_endpoint\)/u);
  assert.match(discovery, /isSecureOidcEndpoint\(payload\.userinfo_endpoint\)/u);
  assert.match(discovery, /isSecureOidcEndpoint\(payload\.jwks_uri\)/u);
});
