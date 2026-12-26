import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { build } = require('../../apps/web/node_modules/esbuild');
const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const issuer = 'https://issuer.test/oidc';
const appOrigin = 'https://learn.test';
const SESSION_COOKIE = '__Host-canarylearning_session';
const OIDC_COOKIE = '__Host-canarylearning_voidid';
const BINDING_COOKIE = '__Host-canarylearning_oidc_binding';
const OAUTH_COOKIE = '__Host-canarylearning_oauth';

function b64url(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function cookieFrom(response, name) {
  const line = response.headers.getSetCookie().find((item) => item.startsWith(`${name}=`));
  assert.ok(line, `response should set ${name}`);
  return line.slice(name.length + 1).split(';', 1)[0];
}

function cookieHeader(entries) {
  return Object.entries(entries)
    .filter(([, value]) => value !== null && value !== undefined)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

class LocalStatement {
  constructor(database, sql, values = []) {
    this.database = database;
    this.sql = sql;
    this.values = values;
  }

  bind(...values) {
    return new LocalStatement(this.database, this.sql, values);
  }

  first() {
    return this.database.prepare(this.sql).get(...this.values) ?? null;
  }

  run() {
    const result = this.database.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid ?? 0) } };
  }

  all() {
    const results = this.database.prepare(this.sql).all(...this.values);
    return { success: true, results, meta: { changes: results.length } };
  }
}

class LocalD1 {
  constructor(database) {
    this.database = database;
  }

  prepare(sql) {
    return new LocalStatement(this.database, sql);
  }

  batch(statements) {
    this.database.exec('BEGIN IMMEDIATE');
    try {
      const results = statements.map((statement) => statement.run());
      this.database.exec('COMMIT');
      return results;
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }
}

async function createHarness() {
  const temp = await mkdtemp(join(tmpdir(), 'canarylearning-oidc-route-'));
  const bundlePath = join(temp, 'worker.mjs');
  await build({
    entryPoints: [resolve(here, 'index.ts')],
    outfile: bundlePath,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node24',
    logLevel: 'silent',
  });
  const workerModule = await import(`${pathToFileURL(bundlePath).href}?test=${Date.now()}`);
  const sqlite = new DatabaseSync(':memory:');
  const migrations = (await readdir(resolve(repo, 'workers/migrations')))
    .filter((file) => /^\d+_.*\.sql$/u.test(file))
    .sort();
  for (const migration of migrations) {
    sqlite.exec(await readFile(resolve(repo, 'workers/migrations', migration), 'utf8'));
  }
  const db = new LocalD1(sqlite);
  const env = {
    DB: db,
    USER_DATA: { get: async () => null, put: async () => undefined, delete: async () => undefined },
    ASSETS: { fetch: async () => new Response('asset') },
    GITHUB_CLIENT_ID: 'github-client-test',
    GITHUB_CLIENT_SECRET: 'github-secret-test',
    APP_ORIGIN: appOrigin,
    VOIDID_ISSUER: issuer,
    VOIDID_CLIENT_ID: 'voidid-client-test',
    VOIDID_CLIENT_SECRET: 'voidid-secret-test',
    ADMIN_GITHUB_IDS: '',
  };
  return { temp, sqlite, db, env, worker: workerModule.default };
}

function addCookie(headers, cookies) {
  headers.set('Cookie', cookieHeader(cookies));
}

async function fetchWorker(worker, env, path, options = {}) {
  const headers = new Headers(options.headers ?? {});
  if (options.cookies) addCookie(headers, options.cookies);
  return worker.fetch(new Request(`${appOrigin}${path}`, { ...options, headers }), env);
}

async function signIdToken(privateKey, nonce, claimOverrides = {}) {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-key' }));
  const payload = b64url(JSON.stringify({
    iss: issuer,
    sub: 'voidid-subject-X',
    aud: 'voidid-client-test',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 600,
    nonce,
    ...claimOverrides,
  }));
  const signingInput = `${header}.${payload}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(signingInput));
  return `${signingInput}.${b64url(signature)}`;
}

test('Worker routes require same-GitHub reauthentication before explicit VoidID binding', async () => {
  const { temp, sqlite, db, env, worker } = await createHarness();
  const originalFetch = globalThis.fetch;
  const { privateKey, publicKey } = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };
  const publicJwks = { keys: [jwk] };
  const now = new Date().toISOString();
  const users = [
    { id: 'user-A', githubId: '101', login: 'account-a', session: 'session-token-A' },
    { id: 'user-B', githubId: '202', login: 'account-b', session: 'session-token-B' },
  ];
  for (const user of users) {
    sqlite.prepare('INSERT INTO users (id, github_id, github_login, display_name, avatar_url, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(user.id, user.githubId, user.login, null, null, now, now);
    sqlite.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(await sha256Hex(user.session), user.id, now, new Date(Date.now() + 60_000).toISOString());
  }

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.href === `${issuer}/.well-known/openid-configuration`) {
      return Response.json({
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        userinfo_endpoint: `${issuer}/userinfo`,
        jwks_uri: `${issuer}/jwks`,
      });
    }
    if (url.href === `${issuer}/jwks`) return Response.json(publicJwks);
    if (url.href === `${issuer}/token`) {
      const form = new URLSearchParams(String(init.body));
      assert.equal(form.get('code'), 'voidid-code');
      const stateCookie = cookieFrom(oidcStartResponse, OIDC_COOKIE);
      const nonce = stateCookie.split('.')[2];
      return Response.json({ access_token: 'voidid-access-token', id_token: await signIdToken(privateKey, nonce) });
    }
    if (url.href === `${issuer}/userinfo`) {
      return Response.json({ sub: 'voidid-subject-X', preferred_username: 'voidid-user', name: 'VoidID User' });
    }
    if (url.href === 'https://github.com/login/oauth/access_token') {
      const payload = JSON.parse(String(init.body));
      return Response.json({ access_token: payload.code === 'github-B' ? 'github-access-B' : 'github-access-A' });
    }
    if (url.href === 'https://api.github.com/user') {
      const token = new Headers(init.headers).get('Authorization');
      const isB = token === 'Bearer github-access-B';
      return Response.json({ id: isB ? 202 : 101, login: isB ? 'account-b' : 'account-a', name: null, avatar_url: null });
    }
    throw new Error(`Unexpected fetch in route integration test: ${url.href}`);
  };

  let oidcStartResponse;
  try {
    const sessionA = users[0].session;
    const sessionB = users[1].session;
    const oidcStart = await fetchWorker(worker, env, '/api/auth/voidid', { cookies: { [SESSION_COOKIE]: sessionA }, redirect: 'manual' });
    assert.equal(oidcStart.status, 302);
    oidcStartResponse = oidcStart;
    const oidcAuthorization = new URL(oidcStart.headers.get('Location'));
    const oidcState = oidcAuthorization.searchParams.get('state');
    const oidcCookie = cookieFrom(oidcStart, OIDC_COOKIE);
    assert.ok(oidcState);
    assert.equal(oidcAuthorization.searchParams.get('code_challenge_method'), 'S256');

    const oidcCallback = await fetchWorker(worker, env, `/api/auth/voidid/callback?code=voidid-code&state=${encodeURIComponent(oidcState)}`, {
      cookies: { [SESSION_COOKIE]: sessionA, [OIDC_COOKIE]: oidcCookie },
      redirect: 'manual',
    });
    assert.equal(oidcCallback.status, 303);
    assert.equal(new URL(oidcCallback.headers.get('Location')).searchParams.get('auth'), 'oidc_binding_required');
    assert.equal(oidcCallback.headers.getSetCookie().some((line) => line.startsWith(`${SESSION_COOKIE}=`)), false, 'VoidID callback must not replace A session');
    let bindingToken = cookieFrom(oidcCallback, BINDING_COOKIE);

    const noSessionStart = await fetchWorker(worker, env, '/api/auth/github', {
      headers: { 'CF-Connecting-IP': '203.0.113.7' },
      cookies: { [BINDING_COOKIE]: bindingToken },
      redirect: 'manual',
    });
    assert.equal(noSessionStart.status, 303);
    assert.equal(new URL(noSessionStart.headers.get('Location')).searchParams.get('auth'), 'oidc_binding_session_required');
    const pendingAfterNoSessionStart = sqlite.prepare('SELECT github_oauth_state_hash, github_reauth_target_user_id FROM pending_oidc_bindings').get();
    assert.deepEqual({ ...pendingAfterNoSessionStart }, { github_oauth_state_hash: null, github_reauth_target_user_id: null });
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM sessions').get().count, 2, 'unauthenticated start must not create or replace sessions');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0);

    const cancelWithoutSession = await fetchWorker(worker, env, '/api/auth/oidc-binding/cancel', {
      method: 'POST',
      headers: { Origin: appOrigin },
      body: '{}',
      cookies: { [BINDING_COOKIE]: bindingToken },
    });
    assert.equal(cancelWithoutSession.status, 204, 'a user can cancel a pending flow without an active session');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM pending_oidc_bindings').get().count, 0);

    const secondOidcStart = await fetchWorker(worker, env, '/api/auth/voidid', { cookies: { [SESSION_COOKIE]: sessionA }, redirect: 'manual' });
    oidcStartResponse = secondOidcStart;
    const secondOidcAuthorization = new URL(secondOidcStart.headers.get('Location'));
    const secondOidcCallback = await fetchWorker(worker, env, `/api/auth/voidid/callback?code=voidid-code&state=${encodeURIComponent(secondOidcAuthorization.searchParams.get('state'))}`, {
      cookies: { [SESSION_COOKIE]: sessionA, [OIDC_COOKIE]: cookieFrom(secondOidcStart, OIDC_COOKIE) },
      redirect: 'manual',
    });
    assert.equal(new URL(secondOidcCallback.headers.get('Location')).searchParams.get('auth'), 'oidc_binding_required');
    bindingToken = cookieFrom(secondOidcCallback, BINDING_COOKIE);

    const noProofConfirm = await fetchWorker(worker, env, '/api/auth/oidc-binding/confirm', {
      method: 'POST',
      headers: { Origin: appOrigin },
      body: '{}',
      cookies: { [SESSION_COOKIE]: sessionA, [BINDING_COOKIE]: bindingToken },
    });
    assert.equal(noProofConfirm.status, 409);
    assert.equal((await noProofConfirm.json()).error, 'oidc_reauthentication_required');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0);

    const startGithubReauth = async (sessionToken = sessionA) => {
      const response = await fetchWorker(worker, env, '/api/auth/github', {
        headers: { 'CF-Connecting-IP': '203.0.113.7' },
        cookies: { [SESSION_COOKIE]: sessionToken, [BINDING_COOKIE]: bindingToken },
        redirect: 'manual',
      });
      assert.equal(response.status, 302);
      const authorization = new URL(response.headers.get('Location'));
      assert.equal(sqlite.prepare('SELECT github_reauth_target_user_id FROM pending_oidc_bindings').get().github_reauth_target_user_id, 'user-A');
      return { state: authorization.searchParams.get('state'), oauthCookie: cookieFrom(response, OAUTH_COOKIE) };
    };

    const mismatchedAttempt = await startGithubReauth();
    const wrongState = await fetchWorker(worker, env, `/api/auth/github/callback?code=github-A&state=not-the-state`, {
      cookies: { [SESSION_COOKIE]: sessionA, [BINDING_COOKIE]: bindingToken, [OAUTH_COOKIE]: mismatchedAttempt.oauthCookie },
      redirect: 'manual',
    });
    assert.equal(new URL(wrongState.headers.get('Location')).searchParams.get('auth'), 'invalid_state');
    assert.equal(sqlite.prepare('SELECT github_reauthenticated_github_id FROM pending_oidc_bindings').get().github_reauthenticated_github_id, null);

    const mismatch = await fetchWorker(worker, env, `/api/auth/github/callback?code=github-B&state=${encodeURIComponent(mismatchedAttempt.state)}`, {
      cookies: { [SESSION_COOKIE]: sessionA, [BINDING_COOKIE]: bindingToken, [OAUTH_COOKIE]: mismatchedAttempt.oauthCookie },
      redirect: 'manual',
    });
    assert.equal(mismatch.status, 303);
    assert.equal(new URL(mismatch.headers.get('Location')).searchParams.get('auth'), 'oidc_binding_account_mismatch');
    const proofAfterB = sqlite.prepare('SELECT github_reauthenticated_github_id, github_reauthenticated_at FROM pending_oidc_bindings').get();
    assert.deepEqual({ ...proofAfterB }, { github_reauthenticated_github_id: null, github_reauthenticated_at: null }, 'B callback must not write proof');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0, 'B callback must not create identity mapping');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM sessions').get().count, 2, 'B callback must not create or replace sessions');

    const switchedSessionAttempt = await startGithubReauth();
    const switchedSessionCallback = await fetchWorker(worker, env, `/api/auth/github/callback?code=github-B&state=${encodeURIComponent(switchedSessionAttempt.state)}`, {
      cookies: { [SESSION_COOKIE]: sessionB, [BINDING_COOKIE]: bindingToken, [OAUTH_COOKIE]: switchedSessionAttempt.oauthCookie },
      redirect: 'manual',
    });
    assert.equal(switchedSessionCallback.status, 303);
    assert.equal(new URL(switchedSessionCallback.headers.get('Location')).searchParams.get('auth'), 'oidc_binding_account_mismatch', 'B session and B GitHub subject must not replace A, which started this state');
    const proofAfterSessionSwitch = sqlite.prepare('SELECT github_reauth_target_user_id, github_reauthenticated_github_id, github_reauthenticated_at FROM pending_oidc_bindings').get();
    assert.deepEqual({ ...proofAfterSessionSwitch }, {
      github_reauth_target_user_id: 'user-A',
      github_reauthenticated_github_id: null,
      github_reauthenticated_at: null,
    }, 'a callback under B session must not write proof for A binding');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0, 'session-switch callback must not create identity mapping');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM sessions').get().count, 2, 'session-switch callback must preserve both existing sessions');
    const switchedSessionConfirm = await fetchWorker(worker, env, '/api/auth/oidc-binding/confirm', {
      method: 'POST',
      headers: { Origin: appOrigin },
      body: '{}',
      cookies: { [SESSION_COOKIE]: sessionB, [BINDING_COOKIE]: bindingToken },
    });
    assert.equal(switchedSessionConfirm.status, 409, 'B cannot confirm A binding after its mismatched callback');
    assert.equal((await switchedSessionConfirm.json()).error, 'oidc_reauthentication_required');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0);

    const matchingAttempt = await startGithubReauth();
    const matchingCallback = await fetchWorker(worker, env, `/api/auth/github/callback?code=github-A&state=${encodeURIComponent(matchingAttempt.state)}`, {
      cookies: { [SESSION_COOKIE]: sessionA, [BINDING_COOKIE]: bindingToken, [OAUTH_COOKIE]: matchingAttempt.oauthCookie },
      redirect: 'manual',
    });
    assert.equal(matchingCallback.status, 303);
    assert.equal(new URL(matchingCallback.headers.get('Location')).searchParams.get('auth'), 'oidc_binding_confirm');
    assert.equal(matchingCallback.headers.getSetCookie().some((line) => line.startsWith(`${SESSION_COOKIE}=`)), false, 'matching reauth must preserve the existing cookie');
    const proofAfterA = sqlite.prepare('SELECT github_reauthenticated_github_id, github_reauthenticated_at FROM pending_oidc_bindings').get();
    assert.equal(proofAfterA.github_reauthenticated_github_id, '101');
    assert.ok(Date.parse(proofAfterA.github_reauthenticated_at) >= Date.parse(now));
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0, 'callback alone must not bind the OIDC identity');
    const pendingTimes = sqlite.prepare('SELECT created_at, expires_at FROM pending_oidc_bindings').get();
    sqlite.prepare('UPDATE pending_oidc_bindings SET github_reauthenticated_at = ?').run(new Date(Date.now() + 60_000).toISOString());
    const futureProofConfirm = await fetchWorker(worker, env, '/api/auth/oidc-binding/confirm', {
      method: 'POST',
      headers: { Origin: appOrigin },
      body: '{}',
      cookies: { [SESSION_COOKIE]: sessionA, [BINDING_COOKIE]: bindingToken },
    });
    assert.equal(futureProofConfirm.status, 409, 'a future reauthentication timestamp is invalid');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0);
    const staleCreatedAt = new Date(Date.now() - 12 * 60_000).toISOString();
    const staleProofAt = new Date(Date.now() - 11 * 60_000).toISOString();
    sqlite.prepare('UPDATE pending_oidc_bindings SET created_at = ?, expires_at = ?, github_reauthenticated_at = ?')
      .run(staleCreatedAt, new Date(Date.now() + 60_000).toISOString(), staleProofAt);
    const staleProofConfirm = await fetchWorker(worker, env, '/api/auth/oidc-binding/confirm', {
      method: 'POST',
      headers: { Origin: appOrigin },
      body: '{}',
      cookies: { [SESSION_COOKIE]: sessionA, [BINDING_COOKIE]: bindingToken },
    });
    assert.equal(staleProofConfirm.status, 409, 'a proof outside the binding lifetime is invalid');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0);
    sqlite.prepare('UPDATE pending_oidc_bindings SET created_at = ?, expires_at = ?, github_reauthenticated_at = ?')
      .run(pendingTimes.created_at, pendingTimes.expires_at, proofAfterA.github_reauthenticated_at);

    const wrongUserConfirm = await fetchWorker(worker, env, '/api/auth/oidc-binding/confirm', {
      method: 'POST',
      headers: { Origin: appOrigin },
      body: '{}',
      cookies: { [SESSION_COOKIE]: sessionB, [BINDING_COOKIE]: bindingToken },
    });
    assert.equal(wrongUserConfirm.status, 409);
    assert.equal((await wrongUserConfirm.json()).error, 'oidc_reauthentication_required');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0, 'wrong current user cannot consume A proof');

    const confirm = await fetchWorker(worker, env, '/api/auth/oidc-binding/confirm', {
      method: 'POST',
      headers: { Origin: appOrigin },
      body: '{}',
      cookies: { [SESSION_COOKIE]: sessionA, [BINDING_COOKIE]: bindingToken },
    });
    assert.equal(confirm.status, 204);
    const mapping = sqlite.prepare('SELECT issuer, subject, user_id FROM oidc_identities').get();
    assert.deepEqual({ ...mapping }, { issuer, subject: 'voidid-subject-X', user_id: 'user-A' });
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM sessions').get().count, 2, 'explicit binding must retain both existing sessions');
    const sessionCheck = await fetchWorker(worker, env, '/api/session', { cookies: { [SESSION_COOKIE]: sessionA } });
    assert.equal((await sessionCheck.json()).user.githubId, '101');

    const replay = await fetchWorker(worker, env, '/api/auth/oidc-binding/confirm', {
      method: 'POST',
      headers: { Origin: appOrigin },
      body: '{}',
      cookies: { [SESSION_COOKIE]: sessionA, [BINDING_COOKIE]: bindingToken },
    });
    assert.equal(replay.status, 409, 'a consumed pending proof cannot be replayed');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 1);
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
    await rm(temp, { recursive: true, force: true });
  }
});

test('VoidID callback rejects invalid ID Token signature, issuer, audience, and expiry before D1 writes', async () => {
  const { temp, sqlite, env, worker } = await createHarness();
  const originalFetch = globalThis.fetch;
  const { privateKey: trustedPrivateKey, publicKey: trustedPublicKey } = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const { privateKey: untrustedPrivateKey } = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const trustedJwk = { ...(await crypto.subtle.exportKey('jwk', trustedPublicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };
  const scenarios = [
    { name: 'signature by an untrusted key', code: 'bad-signature', privateKey: untrustedPrivateKey, claimOverrides: {} },
    { name: 'issuer mismatch', code: 'wrong-issuer', privateKey: trustedPrivateKey, claimOverrides: { iss: 'https://attacker.example/oidc' } },
    { name: 'audience mismatch', code: 'wrong-audience', privateKey: trustedPrivateKey, claimOverrides: { aud: 'another-client' } },
    { name: 'expired token', code: 'expired-token', privateKey: trustedPrivateKey, claimOverrides: { exp: Math.floor(Date.now() / 1000) - 60 } },
  ];
  let activeScenario = null;
  let activeStartResponse = null;
  let userinfoRequests = 0;

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.href === `${issuer}/.well-known/openid-configuration`) {
      return Response.json({
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        userinfo_endpoint: `${issuer}/userinfo`,
        jwks_uri: `${issuer}/jwks`,
      });
    }
    if (url.href === `${issuer}/jwks`) return Response.json({ keys: [trustedJwk] });
    if (url.href === `${issuer}/token`) {
      assert.ok(activeScenario, 'token exchange should correspond to one invalid-token scenario');
      assert.ok(activeStartResponse, 'token exchange should follow a fresh authorization start');
      const form = new URLSearchParams(String(init.body));
      assert.equal(form.get('code'), activeScenario.code);
      const nonce = cookieFrom(activeStartResponse, OIDC_COOKIE).split('.')[2];
      return Response.json({
        access_token: 'simulated-access-token',
        id_token: await signIdToken(activeScenario.privateKey, nonce, activeScenario.claimOverrides),
      });
    }
    if (url.href === `${issuer}/userinfo`) {
      userinfoRequests += 1;
      return Response.json({ sub: 'voidid-subject-X', preferred_username: 'voidid-user' });
    }
    throw new Error(`Unexpected fetch in invalid ID Token route test: ${url.href}`);
  };

  try {
    for (const scenario of scenarios) {
      activeScenario = scenario;
      const start = await fetchWorker(worker, env, '/api/auth/voidid', { redirect: 'manual' });
      assert.equal(start.status, 302, `${scenario.name}: authorization should start`);
      activeStartResponse = start;
      const authorization = new URL(start.headers.get('Location'));
      const state = authorization.searchParams.get('state');
      assert.ok(state, `${scenario.name}: authorization state should exist`);
      const callback = await fetchWorker(worker, env, `/api/auth/voidid/callback?code=${encodeURIComponent(scenario.code)}&state=${encodeURIComponent(state)}`, {
        cookies: { [OIDC_COOKIE]: cookieFrom(start, OIDC_COOKIE) },
        redirect: 'manual',
      });
      assert.equal(callback.status, 303, `${scenario.name}: callback should reject the ID Token`);
      assert.equal(new URL(callback.headers.get('Location')).searchParams.get('auth'), 'voidid_invalid_nonce', `${scenario.name}: invalid ID Token should fail closed`);
      assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM users').get().count, 0, `${scenario.name}: no user should be created`);
      assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM sessions').get().count, 0, `${scenario.name}: no session should be created`);
      assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM oidc_identities').get().count, 0, `${scenario.name}: no identity mapping should be created`);
      assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM pending_oidc_bindings').get().count, 0, `${scenario.name}: no pending account binding should be created`);
    }
    assert.equal(userinfoRequests, 0, 'rejected tokens must not be used to retrieve a profile');
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
    await rm(temp, { recursive: true, force: true });
  }
});
