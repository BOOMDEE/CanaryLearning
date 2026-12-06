import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  consumeOAuthState,
  createOAuthRateLimitKeyHash,
  insertOAuthStateWithinLimit,
  normalizeClientIp,
  OAUTH_START_RATE_LIMIT,
  OAUTH_START_WINDOW_MS,
} from './oauth-rate-limit.ts';

class SQLiteD1 {
  constructor(database, { failPrepare = () => false } = {}) {
    this.native = database;
    this.failPrepare = failPrepare;
  }

  prepare(sql) {
    const failPrepare = this.failPrepare(sql);
    const database = this.native;
    return {
      bind(...values) {
        return {
          first: async () => {
            if (failPrepare) throw new Error('simulated D1 prepare failure');
            return database.prepare(sql).get(...values) ?? null;
          },
        };
      },
    };
  }
}

async function createD1({ includeRateLimitMigration = true, failPrepare } = {}) {
  const database = new DatabaseSync(':memory:');
  const migration1 = await readFile(new URL('../migrations/0001_auth_and_cloud_data.sql', import.meta.url), 'utf8');
  database.exec(migration1);
  if (includeRateLimitMigration) {
    const migration2 = await readFile(
      new URL('../migrations/0002_oauth_start_rate_limit.sql', import.meta.url),
      'utf8',
    );
    database.exec(migration2);
  }
  return new SQLiteD1(database, { failPrepare });
}

function stateInput(stateHash, rateLimitKeyHash, createdAt) {
  return {
    stateHash,
    rateLimitKeyHash,
    createdAt,
    expiresAt: new Date(Date.parse(createdAt) + OAUTH_START_WINDOW_MS).toISOString(),
  };
}

test('normalizes IPv4 and IPv6, and rejects absent, malformed, ambiguous, or oversized addresses', () => {
  assert.equal(normalizeClientIp('192.0.2.15'), '192.0.2.15');
  assert.equal(normalizeClientIp('2001:0db8:0:0:0:0:0:1'), '2001:db8::1');
  assert.equal(normalizeClientIp(null), null);
  assert.equal(normalizeClientIp(' 192.0.2.15'), null);
  assert.equal(normalizeClientIp('192.0.2.15, 198.51.100.2'), null);
  assert.equal(normalizeClientIp('256.0.0.1'), null);
  assert.equal(normalizeClientIp('x'.repeat(65)), null);
});

test('rate-limit keys are stable per secret and address, opaque, and change when the secret rotates', async () => {
  const clientIp = '203.0.113.24';
  const first = await createOAuthRateLimitKeyHash(clientIp, 'oauth-secret-a');
  const repeat = await createOAuthRateLimitKeyHash(clientIp, 'oauth-secret-a');
  const otherIp = await createOAuthRateLimitKeyHash('203.0.113.25', 'oauth-secret-a');
  const rotated = await createOAuthRateLimitKeyHash(clientIp, 'oauth-secret-b');

  assert.match(first, /^[0-9a-f]{64}$/u);
  assert.equal(first, repeat);
  assert.notEqual(first, otherIp);
  assert.notEqual(first, rotated);
  assert.equal(first.includes(clientIp), false);
});

test('the D1 conditional insert enforces the exact limit, counts consumed states, and isolates addresses', async () => {
  const DB = await createD1();
  try {
    const key = 'a'.repeat(64);
    const createdAt = '2026-12-06T00:00:00.000Z';
    const attempts = await Promise.all(
      Array.from({ length: OAUTH_START_RATE_LIMIT * 3 }, (_, index) =>
        insertOAuthStateWithinLimit(DB, stateInput(`state-${index}`, key, createdAt)),
      ),
    );
    assert.equal(attempts.filter(Boolean).length, OAUTH_START_RATE_LIMIT);

    assert.equal(await consumeOAuthState(DB, 'state-0', '2026-12-06T00:00:01.000Z'), true);
    assert.equal(await consumeOAuthState(DB, 'state-0', '2026-12-06T00:00:02.000Z'), false);
    assert.equal(
      await insertOAuthStateWithinLimit(DB, stateInput('state-over-limit', key, '2026-12-06T00:00:02.000Z')),
      false,
    );
    assert.equal(
      DB.native.prepare('SELECT COUNT(*) AS count FROM oauth_states').get().count,
      OAUTH_START_RATE_LIMIT,
    );

    assert.equal(
      await insertOAuthStateWithinLimit(
        DB,
        stateInput('different-address', 'b'.repeat(64), '2026-12-06T00:00:02.000Z'),
      ),
      true,
    );
  } finally {
    DB.native.close();
  }
});

test('state consumption rejects an expired state and retains the rate-limit row', async () => {
  const DB = await createD1();
  try {
    const createdAt = '2026-12-06T00:00:00.000Z';
    assert.equal(
      await insertOAuthStateWithinLimit(
        DB,
        stateInput('expiring-state', '9'.repeat(64), createdAt),
      ),
      true,
    );
    assert.equal(await consumeOAuthState(DB, 'expiring-state', '2026-12-06T00:10:00.000Z'), false);
    assert.equal(DB.native.prepare('SELECT COUNT(*) AS count FROM oauth_states').get().count, 1);
    assert.equal(
      DB.native.prepare('SELECT consumed_at FROM oauth_states WHERE state_hash = ?').get('expiring-state')
        .consumed_at,
      null,
    );
  } finally {
    DB.native.close();
  }
});

test('a state is counted just before the rolling-window boundary but expires exactly at the boundary', async () => {
  const DB = await createD1();
  try {
    const key = 'c'.repeat(64);
    const start = Date.parse('2026-12-06T00:00:00.000Z');
    for (let index = 0; index < OAUTH_START_RATE_LIMIT; index += 1) {
      assert.equal(
        await insertOAuthStateWithinLimit(
          DB,
          stateInput(`boundary-${index}`, key, new Date(start).toISOString()),
        ),
        true,
      );
    }

    const oneMillisecondBefore = new Date(start + OAUTH_START_WINDOW_MS - 1).toISOString();
    assert.equal(
      await insertOAuthStateWithinLimit(DB, stateInput('before-boundary', key, oneMillisecondBefore)),
      false,
    );
    const exactBoundary = new Date(start + OAUTH_START_WINDOW_MS).toISOString();
    assert.equal(
      await insertOAuthStateWithinLimit(DB, stateInput('at-boundary', key, exactBoundary)),
      true,
    );
  } finally {
    DB.native.close();
  }
});

test('legacy OAuth states without a pseudonym do not block a migrated limiter', async () => {
  const DB = await createD1();
  try {
    const createdAt = '2026-12-06T00:00:00.000Z';
    const insertLegacy = DB.native.prepare(
      'INSERT INTO oauth_states (state_hash, created_at, expires_at) VALUES (?, ?, ?)',
    );
    for (let index = 0; index < OAUTH_START_RATE_LIMIT; index += 1) {
      insertLegacy.run(`legacy-${index}`, createdAt, '2026-12-06T00:10:00.000Z');
    }
    assert.equal(
      await insertOAuthStateWithinLimit(
        DB,
        stateInput('new-state', 'd'.repeat(64), '2026-12-06T00:00:01.000Z'),
      ),
      true,
    );
  } finally {
    DB.native.close();
  }
});

test('D1 errors and a missing rate-limit migration reject admission instead of bypassing it', async () => {
  const DB = await createD1({ failPrepare: (sql) => sql.includes('INSERT INTO oauth_states') });
  try {
    await assert.rejects(
      insertOAuthStateWithinLimit(
        DB,
        stateInput('failing-state', 'e'.repeat(64), '2026-12-06T00:00:00.000Z'),
      ),
      /simulated D1 prepare failure/u,
    );
    assert.equal(DB.native.prepare('SELECT COUNT(*) AS count FROM oauth_states').get().count, 0);
  } finally {
    DB.native.close();
  }

  const unmigrated = await createD1({ includeRateLimitMigration: false });
  try {
    await assert.rejects(
      insertOAuthStateWithinLimit(
        unmigrated,
        stateInput('unmigrated-state', 'f'.repeat(64), '2026-12-06T00:00:00.000Z'),
      ),
      /no column named rate_limit_key_hash/u,
    );
  } finally {
    unmigrated.native.close();
  }
});
