import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_SOURCE_KEYS,
  commitLocalBackupImport,
  countLocalBackupRecords,
  createLocalBackup,
  LocalBackupChangedSincePreviewError,
  LocalBackupReadError,
  LocalBackupValidationError,
  LocalBackupWriteError,
  LOCAL_BACKUP_FORMAT,
  LOCAL_BACKUP_SCHEMA_VERSION,
  MAX_LOCAL_BACKUP_SIZE_BYTES,
  parseLocalBackup,
  previewLocalBackupImport,
} from './backup.ts';

const allowedKeys = new Set(BACKUP_SOURCE_KEYS);
assert.equal(allowedKeys.size, 5);

function makeStorage(values = new Map(), failReadKey = null) {
  const reads = [];
  return {
    reads,
    getItem(key) {
      reads.push(key);
      if (!allowedKeys.has(key)) throw new Error(`Unexpected storage access: ${key}`);
      if (key === failReadKey) throw new Error('read failed');
      return values.get(key) ?? null;
    },
  };
}

function makeWritableStorage(values = new Map(), options = {}) {
  const reads = [];
  const writes = [];
  const removals = [];
  let failedOnce = false;
  return {
    reads,
    writes,
    removals,
    values,
    getItem(key) {
      reads.push(key);
      if (!allowedKeys.has(key)) throw new Error(`Unexpected storage access: ${key}`);
      if (key === options.failReadKey) throw new Error('read failed');
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      writes.push(key);
      if (!allowedKeys.has(key)) throw new Error(`Unexpected storage access: ${key}`);
      if (key === options.failAlwaysKey) throw new Error('write failed permanently');
      if (key === options.failOnceKey && !failedOnce) {
        failedOnce = true;
        throw new Error('write failed once');
      }
      values.set(key, value);
    },
    removeItem(key) {
      removals.push(key);
      if (!allowedKeys.has(key)) throw new Error(`Unexpected storage access: ${key}`);
      if (key === options.failRemoveKey) throw new Error('remove failed');
      values.delete(key);
    },
  };
}

const [taskKey, recallKey, mistakeKey, knowledgeKey, podcastKey] = BACKUP_SOURCE_KEYS;

const sampleTask = {
  id: 'task-1',
  title: '复习代数',
  completed: false,
  createdAt: '2026-12-05T08:00:00.000Z',
};
const sampleCard = {
  id: 'recall-1',
  question: '什么是方程？',
  answer: '含有未知数的等式。',
  status: 'again',
  createdAt: '2026-12-05T08:10:00.000Z',
};
const sampleMistake = {
  id: 'mistake-1',
  question: '解方程 2x=8',
  ownAnswer: 'x=8',
  correctAnswer: 'x=4',
  knowledgePoint: '等式性质',
  reason: 'calculation',
  status: 'needs-review',
  createdAt: '2026-12-05T08:20:00.000Z',
};
const sampleNote = {
  id: 'note-1',
  title: '代数笔记',
  body: '等式两边同时除以非零数。',
  tags: ['数学', '代数'],
  createdAt: '2026-12-05T08:30:00.000Z',
  updatedAt: '2026-12-05T08:35:00.000Z',
};
const sampleSegment = {
  id: 'segment-1',
  title: '开场',
  body: '今天我们从一个问题开始。',
};
const samplePodcastProject = {
  id: 'podcast-1',
  title: '代数入门',
  createdAt: '2026-12-05T09:00:00.000Z',
  updatedAt: '2026-12-05T09:10:00.000Z',
  segments: [sampleSegment],
};

function emptyCoreData() {
  return {
    learningHub: { tasks: [] },
    recallStudio: { cards: [] },
    mistakeBook: { entries: [] },
    knowledgeSpace: { notes: [] },
  };
}

function emptyData() {
  return { ...emptyCoreData(), podcastStudio: { projects: [] } };
}

function makeBackup(data = emptyData()) {
  return {
    format: LOCAL_BACKUP_FORMAT,
    schemaVersion: LOCAL_BACKUP_SCHEMA_VERSION,
    exportedAt: '2026-12-06T00:00:00.000Z',
    data,
  };
}

function makeV1Backup(data = emptyCoreData()) {
  return {
    format: LOCAL_BACKUP_FORMAT,
    schemaVersion: 1,
    exportedAt: '2026-12-05T00:00:00.000Z',
    data,
  };
}

function makeCurrentValues() {
  return new Map([
    [taskKey, JSON.stringify([sampleTask])],
    [recallKey, JSON.stringify([sampleCard])],
    [mistakeKey, JSON.stringify([sampleMistake])],
    [knowledgeKey, JSON.stringify([sampleNote])],
    [podcastKey, JSON.stringify([samplePodcastProject])],
  ]);
}

test('空存储生成 schema v2，包含五类模块和固定导出时间', () => {
  const storage = makeStorage();
  const backup = createLocalBackup(storage, new Date('2026-12-06T00:00:00.000Z'));

  assert.deepEqual(backup, {
    format: LOCAL_BACKUP_FORMAT,
    schemaVersion: 2,
    exportedAt: '2026-12-06T00:00:00.000Z',
    data: emptyData(),
  });
  assert.equal(LOCAL_BACKUP_SCHEMA_VERSION, 2);
  assert.equal(countLocalBackupRecords(storage), 0);
  assert.deepEqual(new Set(storage.reads), allowedKeys);
});

test('导出五类有效记录、播客段落顺序与精确字段，不泄露额外字段', () => {
  const task = { ...sampleTask, privateToken: 'must-not-export-task-extra' };
  const card = { ...sampleCard, status: 'mastered', privateToken: 'must-not-export-card-extra' };
  const mistake = { ...sampleMistake, privateToken: 'must-not-export-mistake-extra' };
  const note = { ...sampleNote, privateToken: 'must-not-export-note-extra' };
  const values = new Map([
    [taskKey, JSON.stringify([task])],
    [recallKey, JSON.stringify([card])],
    [mistakeKey, JSON.stringify([mistake])],
    [knowledgeKey, JSON.stringify([note])],
    [podcastKey, JSON.stringify([samplePodcastProject])],
  ]);
  const storage = makeStorage(values);
  const backup = createLocalBackup(storage, new Date('2026-12-06T00:01:00.000Z'));
  const serialized = JSON.stringify(backup);

  assert.deepEqual(backup.data.learningHub.tasks, [sampleTask]);
  assert.deepEqual(backup.data.recallStudio.cards, [{ ...sampleCard, status: 'mastered' }]);
  assert.deepEqual(backup.data.mistakeBook.entries, [sampleMistake]);
  assert.deepEqual(backup.data.knowledgeSpace.notes, [sampleNote]);
  assert.deepEqual(backup.data.podcastStudio.projects, [samplePodcastProject]);
  assert.equal(countLocalBackupRecords(storage), 6);
  assert.equal(serialized.includes('must-not-export'), false);
  assert.deepEqual(new Set(storage.reads), allowedKeys);
});

test('Podcast Studio 损坏或任一白名单键不可读时拒绝生成不完整备份', () => {
  const storageFailure = makeStorage(new Map(), podcastKey);
  assert.throws(() => createLocalBackup(storageFailure), LocalBackupReadError);

  const malformedData = makeStorage(new Map([[taskKey, '{not json']]));
  assert.throws(() => createLocalBackup(malformedData), LocalBackupReadError);

  const partiallyInvalidTask = makeStorage(
    new Map([[taskKey, JSON.stringify([{ id: 'broken', title: '' }])]]),
  );
  assert.throws(() => createLocalBackup(partiallyInvalidTask), LocalBackupReadError);

  const invalidPodcast = makeStorage(
    new Map([[podcastKey, JSON.stringify([{ ...samplePodcastProject, privateToken: 'bad' }])]]),
  );
  assert.throws(() => createLocalBackup(invalidPodcast), LocalBackupReadError);
});

test('严格解析接受 schema v1 和 v2，拒绝其他版本与根级额外字段', () => {
  const v1 = makeV1Backup();
  const v2 = makeBackup();
  assert.deepEqual(parseLocalBackup(JSON.stringify(v1)), v1);
  assert.deepEqual(parseLocalBackup(JSON.stringify(v2)), v2);

  const unsupported = { ...v2, schemaVersion: 3 };
  assert.throws(
    () => parseLocalBackup(JSON.stringify(unsupported)),
    (error) => error instanceof LocalBackupValidationError && error.code === 'unsupported-version',
  );
  assert.throws(
    () => parseLocalBackup(JSON.stringify({ ...v2, unexpected: true })),
    (error) => error instanceof LocalBackupValidationError && error.code === 'not-backup',
  );
});

test('v1 必须恰好缺少 Podcast 字段，v2 必须恰好包含 Podcast 字段', () => {
  const v1WithPodcast = makeV1Backup({ ...emptyCoreData(), podcastStudio: { projects: [] } });
  const v2WithoutPodcast = { ...makeBackup(), data: emptyCoreData() };
  const v2WithUnknownData = makeBackup({ ...emptyData(), otherData: [] });

  for (const invalid of [v1WithPodcast, v2WithoutPodcast, v2WithUnknownData]) {
    assert.throws(
      () => parseLocalBackup(JSON.stringify(invalid)),
      (error) => error instanceof LocalBackupValidationError && error.code === 'invalid-data',
    );
  }
});

test('严格解析拒绝缺失、非法、重复 ID 和含未知字段的记录及段落', () => {
  const duplicateTaskIds = makeBackup({
    ...emptyData(),
    learningHub: { tasks: [sampleTask, { ...sampleTask, title: '另一条任务' }] },
  });
  const invalidCard = makeBackup({
    ...emptyData(),
    recallStudio: { cards: [{ ...sampleCard, status: 'unknown' }] },
  });
  const unknownTaskField = makeBackup({
    ...emptyData(),
    learningHub: { tasks: [{ ...sampleTask, extra: 'do not silently discard' }] },
  });
  const invalidPodcast = makeBackup({
    ...emptyData(),
    podcastStudio: {
      projects: [{ ...samplePodcastProject, segments: [{ ...sampleSegment, extra: true }] }],
    },
  });
  const duplicatePodcastIds = makeBackup({
    ...emptyData(),
    podcastStudio: {
      projects: [samplePodcastProject, { ...samplePodcastProject, title: '重复项目 ID' }],
    },
  });
  const duplicateSegmentIds = makeBackup({
    ...emptyData(),
    podcastStudio: {
      projects: [{
        ...samplePodcastProject,
        segments: [sampleSegment, { ...sampleSegment, title: '重复段落 ID' }],
      }],
    },
  });

  for (const invalid of [
    duplicateTaskIds,
    invalidCard,
    unknownTaskField,
    invalidPodcast,
    duplicatePodcastIds,
    duplicateSegmentIds,
  ]) {
    assert.throws(
      () => parseLocalBackup(JSON.stringify(invalid)),
      (error) => error instanceof LocalBackupValidationError && error.code === 'invalid-data',
    );
  }
  assert.throws(() => parseLocalBackup('{not json'), (error) => error.code === 'invalid-json');
});

test('严格解析在 JSON 解析前执行 5 MiB 文件内容上限检查', () => {
  assert.throws(
    () => parseLocalBackup(' '.repeat(MAX_LOCAL_BACKUP_SIZE_BYTES + 1)),
    (error) => error instanceof LocalBackupValidationError && error.code === 'too-large',
  );
});

test('导入预览显示 v1 未包含 Podcast、当前播客项目/段落数且不写入', () => {
  const storage = makeWritableStorage(makeCurrentValues());
  const preview = previewLocalBackupImport(
    makeV1Backup({
      learningHub: { tasks: [sampleTask] },
      recallStudio: { cards: [sampleCard] },
      mistakeBook: { entries: [sampleMistake] },
      knowledgeSpace: { notes: [sampleNote] },
    }),
    storage,
  );

  assert.deepEqual(preview.backupCounts, {
    tasks: 1,
    cards: 1,
    entries: 1,
    notes: 1,
    podcastProjects: null,
    podcastSegments: null,
  });
  assert.deepEqual(preview.currentCounts, {
    tasks: 1,
    cards: 1,
    entries: 1,
    notes: 1,
    podcastProjects: 1,
    podcastSegments: 1,
  });
  assert.deepEqual(storage.writes, []);
  assert.deepEqual(storage.removals, []);
  assert.ok(storage.reads.every((key) => allowedKeys.has(key)));
});

test('v2 预览统计脚本项目与全部段落，且不写入', () => {
  const secondSegment = { id: 'segment-2', title: '例题', body: '把等式两边同时除以 2。' };
  const project = { ...samplePodcastProject, segments: [sampleSegment, secondSegment] };
  const storage = makeWritableStorage(makeCurrentValues());
  const preview = previewLocalBackupImport(
    makeBackup({ ...emptyData(), podcastStudio: { projects: [project] } }),
    storage,
  );

  assert.equal(preview.backupCounts.podcastProjects, 1);
  assert.equal(preview.backupCounts.podcastSegments, 2);
  assert.deepEqual(storage.writes, []);
  assert.ok(storage.reads.every((key) => allowedKeys.has(key)));
});

test('合并时各模块按 ID 去重并保留本地冲突项', () => {
  const existingTask = { ...sampleTask, title: '本地标题优先' };
  const incomingTask = { ...sampleTask, title: '备份中的冲突标题' };
  const newTask = { ...sampleTask, id: 'task-2', title: '新增任务' };
  const storage = makeWritableStorage(new Map([[taskKey, JSON.stringify([existingTask])]]));
  const preview = previewLocalBackupImport(
    makeBackup({ ...emptyData(), learningHub: { tasks: [incomingTask, newTask] } }),
    storage,
  );

  commitLocalBackupImport(preview, 'merge', storage);
  assert.deepEqual(JSON.parse(storage.values.get(taskKey)), [existingTask, newTask]);
  assert.deepEqual(JSON.parse(storage.values.get(recallKey)), []);
  assert.deepEqual(JSON.parse(storage.values.get(podcastKey)), []);
  assert.deepEqual(new Set(storage.writes), allowedKeys);
});

test('Podcast 合并保留同 ID 项目和段落冲突，并补入不同 ID 段落及项目', () => {
  const localConflictSegment = { ...sampleSegment, body: '本地段落内容优先。' };
  const localProject = { ...samplePodcastProject, title: '本地脚本标题', segments: [localConflictSegment] };
  const incomingConflictSegment = { ...sampleSegment, body: '备份中的冲突内容。' };
  const incomingOnlySegment = { id: 'segment-2', title: '例题', body: '新段落。' };
  const incomingProject = {
    ...samplePodcastProject,
    title: '备份中的脚本标题',
    updatedAt: '2026-12-06T00:00:00.000Z',
    segments: [incomingConflictSegment, incomingOnlySegment],
  };
  const newProject = {
    ...samplePodcastProject,
    id: 'podcast-2',
    title: '新脚本',
    segments: [{ id: 'segment-new', title: '总结', body: '新项目段落。' }],
  };
  const storage = makeWritableStorage(new Map([[podcastKey, JSON.stringify([localProject])]]));
  const preview = previewLocalBackupImport(
    makeBackup({ ...emptyData(), podcastStudio: { projects: [incomingProject, newProject] } }),
    storage,
  );

  commitLocalBackupImport(preview, 'merge', storage);
  const projects = JSON.parse(storage.values.get(podcastKey));
  assert.equal(projects.length, 2);
  assert.equal(projects[0].title, '本地脚本标题');
  assert.equal(projects[0].updatedAt, samplePodcastProject.updatedAt);
  assert.deepEqual(projects[0].segments, [localConflictSegment, incomingOnlySegment]);
  assert.deepEqual(projects[1], newProject);
});

test('v1 合并只合并四类记录并逐字节保留 Podcast 存储值', () => {
  const unusualRawPodcast = ` [ ${JSON.stringify(samplePodcastProject)} ] `;
  const existingTask = { ...sampleTask, title: '本地优先' };
  const storage = makeWritableStorage(new Map([
    [taskKey, JSON.stringify([existingTask])],
    [podcastKey, unusualRawPodcast],
  ]));
  const preview = previewLocalBackupImport(
    makeV1Backup({ ...emptyCoreData(), learningHub: { tasks: [sampleTask] } }),
    storage,
  );

  commitLocalBackupImport(preview, 'merge', storage);
  assert.equal(storage.values.get(podcastKey), unusualRawPodcast);
  assert.deepEqual(JSON.parse(storage.values.get(taskKey)), [existingTask]);
  assert.deepEqual(new Set(storage.writes), allowedKeys);
});

test('v2 替换五类数据，包括清空的模块、Podcast 项目和段落', () => {
  const storage = makeWritableStorage(makeCurrentValues());
  const replacementProject = { ...samplePodcastProject, id: 'replacement-podcast' };
  const backup = makeBackup({
    ...emptyData(),
    learningHub: { tasks: [{ ...sampleTask, id: 'replacement-task' }] },
    podcastStudio: { projects: [replacementProject] },
  });
  const preview = previewLocalBackupImport(backup, storage);

  assert.deepEqual(preview.currentCounts, {
    tasks: 1,
    cards: 1,
    entries: 1,
    notes: 1,
    podcastProjects: 1,
    podcastSegments: 1,
  });
  commitLocalBackupImport(preview, 'replace', storage);

  assert.deepEqual(JSON.parse(storage.values.get(taskKey)), backup.data.learningHub.tasks);
  assert.deepEqual(JSON.parse(storage.values.get(recallKey)), []);
  assert.deepEqual(JSON.parse(storage.values.get(mistakeKey)), []);
  assert.deepEqual(JSON.parse(storage.values.get(knowledgeKey)), []);
  assert.deepEqual(JSON.parse(storage.values.get(podcastKey)), [replacementProject]);
  assert.deepEqual(new Set(storage.writes), allowedKeys);
});

test('v1 替换只替换四类数据并原样保留现有 Podcast 存储值', () => {
  const originalPodcastValue = `\n${JSON.stringify([samplePodcastProject], null, 2)}\n`;
  const storage = makeWritableStorage(new Map([
    ...makeCurrentValues(),
    [podcastKey, originalPodcastValue],
  ]));
  const backup = makeV1Backup({
    ...emptyCoreData(),
    learningHub: { tasks: [{ ...sampleTask, id: 'v1-replacement-task' }] },
  });
  const preview = previewLocalBackupImport(backup, storage);
  assert.equal(preview.backupCounts.podcastProjects, null);
  assert.equal(preview.currentCounts.podcastProjects, 1);

  commitLocalBackupImport(preview, 'replace', storage);
  assert.deepEqual(JSON.parse(storage.values.get(taskKey)), backup.data.learningHub.tasks);
  assert.deepEqual(JSON.parse(storage.values.get(recallKey)), []);
  assert.equal(storage.values.get(podcastKey), originalPodcastValue);
  assert.deepEqual(new Set(storage.writes), allowedKeys);
});

test('v1 替换在本地原先没有 Podcast 键时也维持 null，不制造空数组键', () => {
  const storage = makeWritableStorage(new Map([[taskKey, JSON.stringify([sampleTask])]]));
  const preview = previewLocalBackupImport(makeV1Backup(), storage);
  commitLocalBackupImport(preview, 'replace', storage);

  assert.equal(storage.values.has(podcastKey), false);
  assert.ok(storage.removals.includes(podcastKey));
  assert.deepEqual(new Set([...storage.writes, ...storage.removals]), allowedKeys);
});

test('预览后 Podcast 键变化时拒绝写入', () => {
  const storage = makeWritableStorage(makeCurrentValues());
  const preview = previewLocalBackupImport(makeBackup(), storage);
  storage.values.set(podcastKey, JSON.stringify([{ ...samplePodcastProject, title: '另一个标签页改动' }]));

  assert.throws(
    () => commitLocalBackupImport(preview, 'replace', storage),
    LocalBackupChangedSincePreviewError,
  );
  assert.deepEqual(storage.writes, []);
});

test('Podcast 键写入中途失败时逆序恢复所有已尝试键', () => {
  const originalValues = makeCurrentValues();
  const before = new Map(originalValues);
  const storage = makeWritableStorage(originalValues, { failOnceKey: podcastKey });
  const preview = previewLocalBackupImport(
    makeBackup({
      ...emptyData(),
      learningHub: { tasks: [{ ...sampleTask, id: 'new-task' }] },
      podcastStudio: { projects: [] },
    }),
    storage,
  );

  assert.throws(
    () => commitLocalBackupImport(preview, 'replace', storage),
    (error) => error instanceof LocalBackupWriteError && error.rollbackSucceeded,
  );
  assert.deepEqual(storage.values, before);
  assert.deepEqual(storage.writes.slice(0, BACKUP_SOURCE_KEYS.length), BACKUP_SOURCE_KEYS);
  assert.deepEqual(storage.writes.slice(BACKUP_SOURCE_KEYS.length), [...BACKUP_SOURCE_KEYS].reverse());
  assert.ok(storage.writes.every((key) => allowedKeys.has(key)));
});

test('写入失败且回滚失败时明确报告未能完整恢复', () => {
  const storage = makeWritableStorage(makeCurrentValues(), {
    failAlwaysKey: podcastKey,
    failRemoveKey: recallKey,
  });
  const preview = previewLocalBackupImport(makeBackup(), storage);

  assert.throws(
    () => commitLocalBackupImport(preview, 'replace', storage),
    (error) => error instanceof LocalBackupWriteError && !error.rollbackSucceeded,
  );
  assert.ok(storage.writes.every((key) => allowedKeys.has(key)));
  assert.ok(storage.removals.every((key) => allowedKeys.has(key)));
});

test('v2 Podcast 写入失败时恢复此前不存在的 Podcast 键', () => {
  const originalValues = new Map([[taskKey, JSON.stringify([sampleTask])]]);
  const before = new Map(originalValues);
  const storage = makeWritableStorage(originalValues, { failOnceKey: podcastKey });
  const preview = previewLocalBackupImport(makeBackup(), storage);

  assert.throws(
    () => commitLocalBackupImport(preview, 'replace', storage),
    (error) => error instanceof LocalBackupWriteError && error.rollbackSucceeded,
  );
  assert.deepEqual(storage.values, before);
  assert.ok(storage.removals.includes(podcastKey));
});

test('当前任一模块损坏时不生成预览，也不写入其他模块', () => {
  const storage = makeWritableStorage(new Map([[podcastKey, '{broken']]));
  assert.throws(() => previewLocalBackupImport(makeBackup(), storage));
  assert.deepEqual(storage.writes, []);
  assert.ok(storage.reads.every((key) => allowedKeys.has(key)));
});

test('任一白名单键读取失败时预览中止，不发生写入', () => {
  const storage = makeWritableStorage(makeCurrentValues(), { failReadKey: podcastKey });
  assert.throws(() => previewLocalBackupImport(makeBackup(), storage));
  assert.deepEqual(storage.writes, []);
  assert.ok(storage.reads.every((key) => allowedKeys.has(key)));
});
