import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  CLOUD_WRITE_BURST_LIMIT,
  CLOUD_WRITE_BURST_WINDOW_MS,
  CLOUD_WRITE_DAILY_LIMIT,
  CLOUD_WRITE_DAY_MS,
  consumeCloudWriteQuota,
} from './cloud-write-quota.ts';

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

async function createD1({ includeQuotaMigration = true, failPrepare } = {}) {
  const database = new DatabaseSync(':memory:');
  const migrationPaths = [
    '../migrations/0001_auth_and_cloud_data.sql',
    '../migrations/0002_oauth_start_rate_limit.sql',
    ...(includeQuotaMigration ? ['../migrations/0003_cloud_data_write_quota.sql'] : []),
  ];
  for (const path of migrationPaths) {
    database.exec(await readFile(new URL(path, import.meta.url), 'utf8'));
  }
  database.prepare(
    `INSERT INTO users (id, github_id, github_login, display_name, avatar_url, created_at, last_seen_at)
     VALUES (?, ?, ?, NULL, NULL, ?, ?)`,
  ).run('account-a', '1001', 'account-a', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
  database.prepare(
    `INSERT INTO users (id, github_id, github_login, display_name, avatar_url, created_at, last_seen_at)
     VALUES (?, ?, ?, NULL, NULL, ?, ?)`,
  ).run('account-b', '1002', 'account-b', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
  return new SQLiteD1(database, { failPrepare });
}

function close(database) {
  database.native.close();
}

test('the D1 conditional upsert enforces exact burst quota under concurrency and the daily quota', async () => {
  const DB = await createD1();
  try {
    const now = Date.parse('2026-12-06T00:00:00.000Z');
    const burstAttempts = await Promise.all(
      Array.from({ length: CLOUD_WRITE_BURST_LIMIT * 3 }, () =>
        consumeCloudWriteQuota(DB, 'account-a', now),
      ),
    );
    assert.equal(burstAttempts.filter((result) => result.allowed).length, CLOUD_WRITE_BURST_LIMIT);
    const burstDenied = burstAttempts.find((result) => !result.allowed);
    assert.equal(burstDenied.reason, 'burst');
    assert.equal(burstDenied.retryAfterSeconds, CLOUD_WRITE_BURST_WINDOW_MS / 1000);

    for (let index = 1; index <= CLOUD_WRITE_DAILY_LIMIT - CLOUD_WRITE_BURST_LIMIT; index += 1) {
      assert.deepEqual(
        await consumeCloudWriteQuota(DB, 'account-a', now + index * CLOUD_WRITE_BURST_WINDOW_MS),
        { allowed: true },
      );
    }
    const dailyDenied = await consumeCloudWriteQuota(
      DB,
      'account-a',
      now + (CLOUD_WRITE_DAILY_LIMIT - CLOUD_WRITE_BURST_LIMIT + 1) * CLOUD_WRITE_BURST_WINDOW_MS,
    );
    assert.equal(dailyDenied.allowed, false);
    assert.equal(dailyDenied.reason, 'daily');
    assert.ok(dailyDenied.retryAfterSeconds > 0);
    assert.ok(dailyDenied.retryAfterSeconds <= CLOUD_WRITE_DAY_MS / 1000);

    assert.deepEqual(await consumeCloudWriteQuota(DB, 'account-b', now), { allowed: true });
  } finally {
    close(DB);
  }
});

test('burst allowance resets after its window and daily allowance resets at UTC midnight', async () => {
  const DB = await createD1();
  try {
    const start = Date.parse('2026-12-06T23:50:00.000Z');
    for (let index = 0; index < CLOUD_WRITE_BURST_LIMIT; index += 1) {
      assert.deepEqual(await consumeCloudWriteQuota(DB, 'account-a', start), { allowed: true });
    }
    assert.equal((await consumeCloudWriteQuota(DB, 'account-a', start + CLOUD_WRITE_BURST_WINDOW_MS - 1)).allowed, false);
    assert.deepEqual(
      await consumeCloudWriteQuota(DB, 'account-a', start + CLOUD_WRITE_BURST_WINDOW_MS),
      { allowed: true },
    );

    const nextUtcDay = Math.floor(start / CLOUD_WRITE_DAY_MS) * CLOUD_WRITE_DAY_MS + CLOUD_WRITE_DAY_MS;
    assert.deepEqual(await consumeCloudWriteQuota(DB, 'account-a', nextUtcDay), { allowed: true });
  } finally {
    close(DB);
  }
});

test('database errors, missing quota schema, and missing account state reject instead of allowing writes', async () => {
  const failing = await createD1({ failPrepare: (sql) => sql.includes('INSERT INTO cloud_data_write_quota') });
  try {
    await assert.rejects(
      consumeCloudWriteQuota(failing, 'account-a', Date.parse('2026-12-06T12:00:00.000Z')),
      /simulated D1 prepare failure/u,
    );
  } finally {
    close(failing);
  }

  const unmigrated = await createD1({ includeQuotaMigration: false });
  try {
    await assert.rejects(
      consumeCloudWriteQuota(unmigrated, 'account-a', Date.parse('2026-12-06T12:00:00.000Z')),
      /no such table: cloud_data_write_quota/u,
    );
  } finally {
    close(unmigrated);
  }

  const deleted = await createD1();
  try {
    await assert.rejects(
      consumeCloudWriteQuota(deleted, 'unknown-account', Date.parse('2026-12-06T12:00:00.000Z')),
      /FOREIGN KEY constraint failed/u,
    );
  } finally {
    close(deleted);
  }

  const diagnosticFailure = await createD1({ failPrepare: (sql) => sql.includes('SELECT burst_window_started_at') });
  try {
    const now = Date.parse('2026-12-06T12:00:00.000Z');
    for (let index = 0; index < CLOUD_WRITE_BURST_LIMIT; index += 1) {
      assert.deepEqual(await consumeCloudWriteQuota(diagnosticFailure, 'account-a', now), { allowed: true });
    }
    await assert.rejects(
      consumeCloudWriteQuota(diagnosticFailure, 'account-a', now),
      /simulated D1 prepare failure/u,
    );
  } finally {
    close(diagnosticFailure);
  }
});

test('quota state stores only per-account counters and UTC window timestamps in isolated SQLite', async () => {
  const DB = await createD1();
  try {
    const columns = DB.native.prepare('PRAGMA table_info(cloud_data_write_quota)').all().map((row) => row.name);
    assert.deepEqual(columns, [
      'user_id',
      'burst_window_started_at',
      'burst_write_count',
      'daily_window_started_at',
      'daily_write_count',
    ]);
    const foreignKeys = DB.native.prepare('PRAGMA foreign_key_list(cloud_data_write_quota)').all();
    assert.equal(foreignKeys.length, 1);
    assert.equal(foreignKeys[0].table, 'users');
    assert.equal(foreignKeys[0].on_delete, 'CASCADE');

    const now = Date.parse('2026-12-06T12:34:56.789Z');
    assert.deepEqual(await consumeCloudWriteQuota(DB, 'account-a', now), { allowed: true });
    const row = DB.native
      .prepare('SELECT * FROM cloud_data_write_quota WHERE user_id = ?')
      .get('account-a');
    assert.equal(row.burst_window_started_at, now);
    assert.equal(row.burst_write_count, 1);
    assert.equal(row.daily_window_started_at, Math.floor(now / CLOUD_WRITE_DAY_MS) * CLOUD_WRITE_DAY_MS);
    assert.equal(row.daily_write_count, 1);
  } finally {
    close(DB);
  }
});
