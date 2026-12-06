import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  MAX_RECALL_SOURCE_LENGTH,
  MIN_RECALL_SOURCE_LENGTH,
  RECALL_AI_LLAMA_MODEL,
  RECALL_AI_DAY_MS,
  RECALL_AI_MODEL,
  RECALL_AI_PROJECT_DAILY_LIMIT,
  RECALL_AI_USER_DAILY_LIMIT,
  consumeRecallAiQuota,
  parseRecallAiDrafts,
  parseRecallAiSettings,
  parseRecallSourceText,
  recallAiOutputFailureMessage,
} from './recall-ai.ts';

const sourceText =
  '植物通过光合作用制造有机物。叶绿体是光合作用的场所，光照、水和二氧化碳是重要条件。\n' +
  '在光照下，植物吸收二氧化碳和水，形成有机物并释放氧气。叶片中的叶绿体含有叶绿素，可以吸收光能。';

class SQLiteD1 {
  constructor(database, { failPrepare = () => false } = {}) {
    this.native = database;
    this.failPrepare = failPrepare;
  }

  prepare(sql) {
    const shouldFail = this.failPrepare(sql);
    const database = this.native;
    return {
      bind(...values) {
        return {
          first: async () => {
            if (shouldFail) throw new Error('simulated D1 prepare failure');
            return database.prepare(sql).get(...values) ?? null;
          },
          run: async () => {
            if (shouldFail) throw new Error('simulated D1 prepare failure');
            return database.prepare(sql).run(...values);
          },
        };
      },
    };
  }
}

async function createD1({ failPrepare } = {}) {
  const database = new DatabaseSync(':memory:');
  for (const path of [
    '../migrations/0001_auth_and_cloud_data.sql',
    '../migrations/0002_oauth_start_rate_limit.sql',
    '../migrations/0003_cloud_data_write_quota.sql',
    '../migrations/0004_recall_ai_quota.sql',
  ]) {
    database.exec(await readFile(new URL(path, import.meta.url), 'utf8'));
  }
  for (let index = 1; index <= 80; index += 1) {
    const userId = `account-${index}`;
    const githubId = String(1000 + index);
    database.prepare(
      `INSERT INTO users (id, github_id, github_login, display_name, avatar_url, created_at, last_seen_at)
       VALUES (?, ?, ?, NULL, NULL, ?, ?)`,
    ).run(userId, githubId, userId, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
  }
  return new SQLiteD1(database, { failPrepare });
}

function close(database) {
  database.native.close();
}

function response(cards) {
  return { response: JSON.stringify({ cards }) };
}

function chatResponse(cards) {
  return { choices: [{ message: { content: JSON.stringify({ cards }) } }] };
}

const validDrafts = [
  {
    question: '光合作用在哪里进行？',
    answer: '在叶绿体中进行。',
    evidence: '叶绿体是光合作用的场所',
  },
  {
    question: '光合作用会形成什么并释放什么？',
    answer: '形成有机物并释放氧气。',
    evidence: '形成有机物并释放氧气',
  },
];

test('source text validation trims input and enforces clear character bounds', () => {
  assert.equal(parseRecallSourceText(`  ${sourceText}  `), sourceText);
  assert.equal(parseRecallSourceText(null), null);
  assert.equal(parseRecallSourceText('too short'), null);
  assert.equal(parseRecallSourceText('x'.repeat(MIN_RECALL_SOURCE_LENGTH - 1)), null);
  assert.equal(parseRecallSourceText('x'.repeat(MAX_RECALL_SOURCE_LENGTH + 1)), null);
  assert.equal(parseRecallSourceText('x'.repeat(MAX_RECALL_SOURCE_LENGTH))?.length, MAX_RECALL_SOURCE_LENGTH);
});

test('recall AI settings allow only the documented models and bounded parameters', () => {
  assert.deepEqual(parseRecallAiSettings(undefined), {
    model: RECALL_AI_MODEL,
    temperature: 0.2,
    outputTokens: 900,
  });
  assert.deepEqual(parseRecallAiSettings({
    model: RECALL_AI_LLAMA_MODEL,
    temperature: 1,
    outputTokens: 500,
  }), {
    model: RECALL_AI_LLAMA_MODEL,
    temperature: 1,
    outputTokens: 500,
  });
  for (const settings of [
    { model: '@cf/unknown/model', temperature: 0.2, outputTokens: 500 },
    { model: RECALL_AI_MODEL, temperature: -0.1, outputTokens: 500 },
    { model: RECALL_AI_MODEL, temperature: 1.1, outputTokens: 500 },
    { model: RECALL_AI_MODEL, temperature: 0.2, outputTokens: 99 },
    { model: RECALL_AI_MODEL, temperature: 0.2, outputTokens: 901 },
    { model: RECALL_AI_MODEL, temperature: 0.2, outputTokens: 500.5 },
  ]) {
    assert.equal(parseRecallAiSettings(settings), null);
  }
});

test('draft parsing classifies malformed output and keeps strict evidence checks', () => {
  assert.deepEqual(parseRecallAiDrafts(response(validDrafts), sourceText), {
    valid: true,
    drafts: validDrafts,
  });
  assert.deepEqual(parseRecallAiDrafts(chatResponse(validDrafts), sourceText), {
    valid: true,
    drafts: validDrafts,
  });
  assert.deepEqual(parseRecallAiDrafts({ response: 'not JSON' }, sourceText), {
    valid: false,
    reason: 'invalid-json',
  });
  assert.deepEqual(parseRecallAiDrafts({ choices: [{ message: { content: 'not JSON' } }] }, sourceText), {
    valid: false,
    reason: 'invalid-json',
  });
  assert.deepEqual(
    parseRecallAiDrafts(
      response([validDrafts[0], { ...validDrafts[1], answer: '答'.repeat(2_400) }]),
      sourceText,
    ),
    { valid: false, reason: 'invalid-card-content' },
  );
  assert.deepEqual(
    parseRecallAiDrafts(
      { response: `\`\`\`json\n${JSON.stringify({ cards: validDrafts })}\n\`\`\`` },
      sourceText,
    ),
    { valid: true, drafts: validDrafts },
  );
  assert.deepEqual(parseRecallAiDrafts({ response: '{"unexpected":true}' }, sourceText), {
    valid: false,
    reason: 'invalid-draft-structure',
  });
  assert.deepEqual(parseRecallAiDrafts(response(validDrafts.slice(0, 1)), sourceText), {
    valid: false,
    reason: 'invalid-card-count',
  });
  assert.deepEqual(
    parseRecallAiDrafts(
      response([validDrafts[0], { ...validDrafts[1], evidence: '材料里没有的内容' }]),
      sourceText,
    ),
    { valid: false, reason: 'evidence-mismatch' },
  );
  assert.deepEqual(
    parseRecallAiDrafts(
      response([validDrafts[0], { ...validDrafts[1], question: validDrafts[0].question }]),
      sourceText,
    ),
    { valid: false, reason: 'duplicate-question' },
  );
  assert.deepEqual(parseRecallAiDrafts({ response: JSON.stringify({ cards: [] }) }, sourceText), {
    valid: false,
    reason: 'invalid-card-count',
  });
  assert.deepEqual(parseRecallAiDrafts({ response: 42 }, sourceText), {
    valid: false,
    reason: 'missing-response-text',
  });
  assert.match(recallAiOutputFailureMessage('evidence-mismatch'), /原文依据无法在材料中核对/u);
  assert.match(recallAiOutputFailureMessage('invalid-json'), /格式无法读取/u);
  assert.match(recallAiOutputFailureMessage('invalid-json'), /已计入每日用量/u);
});

test('model evidence copied across a pasted line break is accepted without relaxing text or punctuation checks', () => {
  const wrappedSource = '叶绿体是光合作用的场所。\r\n在光照下，植物吸收二氧化碳和水。';
  const modelDrafts = [
    {
      question: '光合作用在哪里进行？',
      answer: '在叶绿体中进行。',
      evidence: '叶绿体是光合作用的场所。在光照下',
    },
    {
      question: '植物吸收什么？',
      answer: '二氧化碳和水。',
      evidence: '植物吸收二氧化碳和水',
    },
  ];
  const modelOutput = response(modelDrafts);

  assert.equal(wrappedSource.includes(modelDrafts[0].evidence), false);
  assert.deepEqual(parseRecallAiDrafts(modelOutput, wrappedSource), {
    valid: true,
    drafts: modelDrafts,
  });

  const changedPunctuation = [
    { ...modelDrafts[0], evidence: '叶绿体是光合作用的场所；在光照下' },
    modelDrafts[1],
  ];
  assert.deepEqual(parseRecallAiDrafts(response(changedPunctuation), wrappedSource), {
    valid: false,
    reason: 'evidence-mismatch',
  });
});

test('per-account and project daily quotas are atomic and refund project capacity for a capped account', async () => {
  const DB = await createD1();
  try {
    const now = Date.parse('2026-12-06T00:00:00.000Z');
    const attempts = await Promise.all(
      Array.from({ length: RECALL_AI_USER_DAILY_LIMIT + 3 }, () =>
        consumeRecallAiQuota(DB, 'account-1', now),
      ),
    );
    assert.equal(attempts.filter((result) => result.allowed).length, RECALL_AI_USER_DAILY_LIMIT);
    assert.ok(attempts.some((result) => !result.allowed && result.scope === 'user'));
    assert.equal(
      DB.native.prepare("SELECT daily_generation_count FROM recall_ai_global_quota WHERE scope = 'project'").get()
        .daily_generation_count,
      RECALL_AI_USER_DAILY_LIMIT,
    );

    for (let account = 2; account <= 20; account += 1) {
      assert.deepEqual(await consumeRecallAiQuota(DB, `account-${account}`, now), { allowed: true });
    }
    assert.equal(
      DB.native.prepare("SELECT daily_generation_count FROM recall_ai_global_quota WHERE scope = 'project'").get()
        .daily_generation_count,
      24,
    );
  } finally {
    close(DB);
  }
});

test('the project-wide limit caps requests across distinct accounts and resets at UTC midnight', async () => {
  const DB = await createD1();
  try {
    const now = Date.parse('2026-12-06T12:00:00.000Z');
    const results = [];
    for (let account = 1; account <= RECALL_AI_PROJECT_DAILY_LIMIT + 1; account += 1) {
      results.push(await consumeRecallAiQuota(DB, `account-${account}`, now));
    }
    assert.equal(results.filter((result) => result.allowed).length, RECALL_AI_PROJECT_DAILY_LIMIT);
    assert.deepEqual(results.at(-1), {
      allowed: false,
      scope: 'project',
      retryAfterSeconds: Math.ceil((Math.floor(now / RECALL_AI_DAY_MS) * RECALL_AI_DAY_MS + RECALL_AI_DAY_MS - now) / 1000),
    });

    const nextUtcDay = Math.floor(now / RECALL_AI_DAY_MS) * RECALL_AI_DAY_MS + RECALL_AI_DAY_MS;
    assert.deepEqual(await consumeRecallAiQuota(DB, 'account-1', nextUtcDay), { allowed: true });
  } finally {
    close(DB);
  }
});

test('quota failures reject safely and do not call or charge model logic', async () => {
  const failing = await createD1({ failPrepare: (sql) => sql.includes('INSERT INTO recall_ai_user_quota') });
  try {
    await assert.rejects(
      consumeRecallAiQuota(failing, 'account-1', Date.parse('2026-12-06T12:00:00.000Z')),
      /simulated D1 prepare failure/u,
    );
    assert.equal(
      failing.native.prepare("SELECT daily_generation_count FROM recall_ai_global_quota WHERE scope = 'project'").get()
        .daily_generation_count,
      0,
    );
  } finally {
    close(failing);
  }
});

test('quota tables contain only account identifiers and counters, with account deletion cleanup', async () => {
  const DB = await createD1();
  try {
    await consumeRecallAiQuota(DB, 'account-1', Date.parse('2026-12-06T12:34:56.789Z'));
    const userColumns = DB.native.prepare('PRAGMA table_info(recall_ai_user_quota)').all().map((row) => row.name);
    assert.deepEqual(userColumns, ['user_id', 'daily_window_started_at', 'daily_generation_count']);
    const globalColumns = DB.native.prepare('PRAGMA table_info(recall_ai_global_quota)').all().map((row) => row.name);
    assert.deepEqual(globalColumns, ['scope', 'daily_window_started_at', 'daily_generation_count']);
    const foreignKeys = DB.native.prepare('PRAGMA foreign_key_list(recall_ai_user_quota)').all();
    assert.equal(foreignKeys[0].table, 'users');
    assert.equal(foreignKeys[0].on_delete, 'CASCADE');

    DB.native.prepare('DELETE FROM users WHERE id = ?').run('account-1');
    assert.equal(DB.native.prepare('SELECT COUNT(*) AS count FROM recall_ai_user_quota').get().count, 0);
  } finally {
    close(DB);
  }
});
