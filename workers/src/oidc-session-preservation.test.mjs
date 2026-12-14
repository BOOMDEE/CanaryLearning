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
  assert.match(callback, /const hadSessionCookie = Boolean\(readCookie\(request, SESSION_COOKIE\)\)/u);
  assert.match(callback, /if \(!hadSessionCookie\) headers\.append\('Set-Cookie', secureCookie\(SESSION_COOKIE/u);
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
