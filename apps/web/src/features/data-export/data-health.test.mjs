import assert from 'node:assert/strict';
import test from 'node:test';
import { BACKUP_SOURCE_KEYS } from './backup.ts';
import {
  createLocalDataDiagnosticBackup,
  inspectLocalDataHealth,
  LocalDataDiagnosticError,
} from './data-health.ts';

const allowedKeys = new Set(BACKUP_SOURCE_KEYS);
assert.equal(allowedKeys.size, 5);

function makeStorage(values = new Map(), failReadKey = null) {
  const reads = [];
  const writes = [];
  return {
    reads,
    writes,
    getItem(key) {
      reads.push(key);
      if (!allowedKeys.has(key)) throw new Error(`Unexpected storage access: ${key}`);
      if (key === failReadKey) throw new Error('read failed');
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key) {
      writes.push(key);
      throw new Error('Health check must never write to storage');
    },
    removeItem(key) {
      writes.push(key);
      throw new Error('Health check must never remove storage values');
    },
  };
}

const [taskKey, recallKey, mistakeKey, knowledgeKey, podcastKey] = BACKUP_SOURCE_KEYS;
const validTask = {
  id: 'task-1',
  title: '本地测试记录',
  completed: false,
  createdAt: '2026-12-06T00:00:00.000Z',
};
const validNote = {
  id: 'note-1',
  title: '测试笔记',
  body: '用于验证笔记格式。',
  tags: [],
  createdAt: '2026-12-06T00:00:00.000Z',
  updatedAt: '2026-12-06T00:00:00.000Z',
};

function statusFor(entries, key) {
  const entry = entries.find((item) => item.storageKey === key);
  assert.ok(entry, `Expected health entry for ${key}`);
  return entry;
}

test('只读检查严格读取五个白名单键并将缺失键标记为空', () => {
  const storage = makeStorage();
  const entries = inspectLocalDataHealth(storage);

  assert.deepEqual(entries.map((entry) => entry.storageKey), BACKUP_SOURCE_KEYS);
  assert.deepEqual(storage.reads, BACKUP_SOURCE_KEYS);
  assert.deepEqual(storage.writes, []);
  assert.ok(entries.every((entry) => entry.status === 'empty' && entry.recordCount === 0));
});

test('分别识别有效记录数、畸形 JSON、非列表结构及部分无法解析的模块数据', () => {
  const partialNoteValue = JSON.stringify([validNote, { id: 'broken', title: '' }]);
  const storage = makeStorage(new Map([
    [taskKey, JSON.stringify([validTask])],
    [recallKey, '{not json'],
    [mistakeKey, JSON.stringify({ entries: [] })],
    [knowledgeKey, partialNoteValue],
    [podcastKey, '[]'],
  ]));

  const entries = inspectLocalDataHealth(storage);
  assert.equal(statusFor(entries, taskKey).status, 'valid');
  assert.equal(statusFor(entries, taskKey).recordCount, 1);
  assert.equal(statusFor(entries, recallKey).status, 'invalid-json');
  assert.equal(statusFor(entries, recallKey).recordCount, null);
  assert.equal(statusFor(entries, mistakeKey).status, 'invalid-shape');
  assert.equal(statusFor(entries, knowledgeKey).status, 'warning');
  assert.equal(statusFor(entries, knowledgeKey).recordCount, 1);
  assert.equal(statusFor(entries, podcastKey).status, 'valid');
  assert.equal(statusFor(entries, podcastKey).recordCount, 0);
  assert.deepEqual(storage.reads, BACKUP_SOURCE_KEYS);
  assert.deepEqual(storage.writes, []);
});

test('单键诊断备份保留原始局部损坏字符串，且只重新读取所选白名单键', () => {
  const rawValue = ` \n${JSON.stringify([validTask, { id: 'broken', title: '题目正文不应被过滤' }], null, 2)} \n`;
  const storage = makeStorage(new Map([[taskKey, rawValue]]));
  const backup = createLocalDataDiagnosticBackup(taskKey, storage, new Date('2026-12-06T01:00:00.000Z'));
  const serialized = JSON.stringify(backup);
  const roundTripped = JSON.parse(serialized);

  assert.deepEqual(storage.reads, [taskKey]);
  assert.deepEqual(storage.writes, []);
  assert.equal(backup.format, 'canarylearning.local-data-diagnostic-backup');
  assert.equal(backup.schemaVersion, 1);
  assert.equal(backup.moduleName, 'Learning Hub · 学习任务');
  assert.equal(backup.storageKey, taskKey);
  assert.equal(roundTripped.rawValue, rawValue);
  assert.deepEqual(JSON.parse(roundTripped.rawValue), [validTask, { id: 'broken', title: '题目正文不应被过滤' }]);
  assert.equal(serialized.includes(recallKey), false);
  assert.equal(serialized.includes('validTask'), false);
});

test('损坏的 Podcast Studio 诊断只包含对应原始键值，不解析后另存局部项目', () => {
  const rawValue = '{"broken podcast raw"';
  const storage = makeStorage(new Map([[podcastKey, rawValue]]));
  const backup = createLocalDataDiagnosticBackup(podcastKey, storage);

  assert.deepEqual(storage.reads, [podcastKey]);
  assert.equal(backup.moduleName, 'Podcast Studio · 播客脚本');
  assert.equal(backup.storageKey, podcastKey);
  assert.equal(backup.rawValue, rawValue);
  assert.deepEqual(storage.writes, []);
});

test('键已为空或有效时拒绝生成故障诊断文件', () => {
  assert.throws(
    () => createLocalDataDiagnosticBackup(taskKey, makeStorage()),
    (error) => error instanceof LocalDataDiagnosticError && error.code === 'no-diagnostic-needed',
  );
  assert.throws(
    () => createLocalDataDiagnosticBackup(taskKey, makeStorage(new Map([[taskKey, JSON.stringify([validTask])]]))),
    (error) => error instanceof LocalDataDiagnosticError && error.code === 'no-diagnostic-needed',
  );
});

test('键无法读取时报告失败且不尝试写入或读取其他键', () => {
  const storage = makeStorage(new Map(), taskKey);
  const entries = inspectLocalDataHealth(storage);
  assert.equal(statusFor(entries, taskKey).status, 'unreadable');
  assert.deepEqual(storage.reads, BACKUP_SOURCE_KEYS);
  assert.deepEqual(storage.writes, []);

  const diagnosticStorage = makeStorage(new Map(), taskKey);
  assert.throws(
    () => createLocalDataDiagnosticBackup(taskKey, diagnosticStorage),
    (error) => error instanceof LocalDataDiagnosticError && error.code === 'unreadable',
  );
  assert.deepEqual(diagnosticStorage.reads, [taskKey]);
  assert.deepEqual(diagnosticStorage.writes, []);
});
