import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getAuthAvailabilityOrUnavailable } from './auth-api.ts';

const appSource = await readFile(new URL('./auth-app.tsx', import.meta.url), 'utf8');

function mockFetch(t, handler) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = handler;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
}

test('auth availability accepts only explicit true values from the status endpoint', async (t) => {
  mockFetch(t, async () => new Response(JSON.stringify({ available: true, voididAvailable: true, githubAvailable: true }), { status: 200 }));
  assert.deepEqual(await getAuthAvailabilityOrUnavailable(), {
    available: true,
    voididAvailable: true,
    githubAvailable: true,
  });
});

test('missing VoidID configuration or failed discovery hides VoidID while retaining GitHub fallback', async (t) => {
  mockFetch(t, async () => new Response(JSON.stringify({ available: true, voididAvailable: false, githubAvailable: true }), { status: 200 }));
  assert.deepEqual(await getAuthAvailabilityOrUnavailable(), {
    available: true,
    voididAvailable: false,
    githubAvailable: true,
  });
});

test('an unavailable VoidNexus/status endpoint fails closed and hides VoidID', async (t) => {
  mockFetch(t, async () => { throw new TypeError('network unavailable'); });
  assert.deepEqual(await getAuthAvailabilityOrUnavailable(), {
    available: false,
    voididAvailable: false,
    githubAvailable: false,
  });
});

test('the browser checks the same-origin status route rather than fetching VoidNexus cross-origin', async (t) => {
  let requestedUrl;
  mockFetch(t, async (input) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({ available: true, voididAvailable: true, githubAvailable: true }), { status: 200 });
  });
  await getAuthAvailabilityOrUnavailable();
  assert.equal(requestedUrl, '/api/auth/status');
  assert.doesNotMatch(requestedUrl, /account\.boomdee\.dpdns\.org/u);
});

test('logout clears provider visibility first and then refreshes availability instead of hardcoding it', () => {
  const start = appSource.indexOf('const handleLogout = useCallback');
  const end = appSource.indexOf('const chooseLegacyData = useCallback', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const logout = appSource.slice(start, end);
  assert.match(logout, /await endSession\(\);[\s\S]*await getAuthAvailabilityOrUnavailable\(\)/u);
  assert.match(logout, /setView\(\{ kind: 'sign-in', available: false, voididAvailable: false, githubAvailable: false/u);
  assert.match(logout, /setView\(\{ kind: 'sign-in', \.\.\.availability/u);
  assert.doesNotMatch(logout, /voididAvailable:\s*true/u);
});
