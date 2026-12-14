import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createMistakeEntry,
  deleteMistakeEntry,
  setMistakeStatus,
  updateMistakeEntry,
} from './model.ts';
import { loadMistakes, saveMistakes } from './storage.ts';

function makeStorage(initialValue = null, options = {}) {
  let value = initialValue;
  return {
    getItem() {
      if (options.failRead) throw new Error('read failed');
      return value;
    },
    setItem(_key, nextValue) {
      if (options.failWrite) throw new Error('write failed');
      value = nextValue;
    },
  };
}

const sampleEntry = {
  id: 'mistake-1',
  question: '一个长方形长 8 厘米、宽 3 厘米，面积是多少？',
  ownAnswer: '22 平方厘米',
  correctAnswer: '24 平方厘米，面积等于长乘宽。',
  knowledgePoint: '长方形面积',
  reason: 'calculation',
  status: 'needs-review',
  createdAt: '2026-12-05T00:00:00.000Z',
};

const editedFields = {
  question: '一个长方形长 8 厘米、宽 4 厘米，面积是多少？',
  ownAnswer: '24 平方厘米',
  correctAnswer: '32 平方厘米，面积等于长乘宽。',
  knowledgePoint: '长方形面积公式',
  reason: 'careless',
};

test('新记录默认为待复习，并保留手动填写的内容', () => {
  const entry = createMistakeEntry({
    question: '题目',
    ownAnswer: '我的答案',
    correctAnswer: '正确答案',
    knowledgePoint: '知识点',
    reason: null,
  });

  assert.equal(entry.question, '题目');
  assert.equal(entry.ownAnswer, '我的答案');
  assert.equal(entry.correctAnswer, '正确答案');
  assert.equal(entry.knowledgePoint, '知识点');
  assert.equal(entry.reason, null);
  assert.equal(entry.status, 'needs-review');
  assert.ok(entry.id.length > 0);
  assert.ok(Number.isFinite(Date.parse(entry.createdAt)));
});

test('编辑字段不会重置复习状态或创建时间', () => {
  const reviewedEntry = { ...sampleEntry, status: 'reviewed' };
  const [updated] = updateMistakeEntry([reviewedEntry], reviewedEntry.id, editedFields);

  assert.equal(updated.question, editedFields.question);
  assert.equal(updated.ownAnswer, editedFields.ownAnswer);
  assert.equal(updated.correctAnswer, editedFields.correctAnswer);
  assert.equal(updated.knowledgePoint, editedFields.knowledgePoint);
  assert.equal(updated.reason, editedFields.reason);
  assert.equal(updated.status, 'reviewed');
  assert.equal(updated.createdAt, reviewedEntry.createdAt);
});

test('复习状态可以在待复习与已复习之间手动切换，并可按 ID 删除', () => {
  const reviewed = setMistakeStatus([sampleEntry], sampleEntry.id, 'reviewed');
  assert.equal(reviewed[0].status, 'reviewed');
  const pending = setMistakeStatus(reviewed, sampleEntry.id, 'needs-review');
  assert.equal(pending[0].status, 'needs-review');
  assert.deepEqual(deleteMistakeEntry(pending, sampleEntry.id), []);
});

test('首次使用返回真实空列表，保存后可恢复错题和状态', () => {
  const storage = makeStorage();
  assert.deepEqual(loadMistakes(storage), { entries: [], warning: null });

  const reviewedEntry = { ...sampleEntry, status: 'reviewed' };
  saveMistakes([reviewedEntry], storage);
  assert.deepEqual(loadMistakes(storage), { entries: [reviewedEntry], warning: null });
});

test('畸形记录、重复 ID 和非法选项会被排除并给出可见警告', () => {
  const duplicate = { ...sampleEntry, question: '重复 ID 的记录' };
  const invalidReason = { ...sampleEntry, id: 'mistake-invalid-reason', reason: 'system-diagnosed' };
  const invalidStatus = { ...sampleEntry, id: 'mistake-invalid-status', status: 'scheduled' };
  const result = loadMistakes(
    makeStorage(JSON.stringify([sampleEntry, duplicate, invalidReason, invalidStatus, { id: '' }])),
  );

  assert.deepEqual(result.entries, [sampleEntry]);
  assert.match(result.warning ?? '', /部分本地错题数据/);
  assert.match(loadMistakes(makeStorage('{not json')).warning ?? '', /无法读取/);
  assert.match(loadMistakes(makeStorage(JSON.stringify({ id: 'not-an-array' }))).warning ?? '', /格式无法识别/);
});

test('存储读失败可见，写入失败会抛给界面处理', () => {
  assert.match(loadMistakes(makeStorage(null, { failRead: true })).warning ?? '', /无法读取/);
  assert.throws(() => saveMistakes([], makeStorage(null, { failWrite: true })), /write failed/);
});
