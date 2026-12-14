import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRecallCard,
  deleteRecallCard,
  setRecallCardStatus,
  updateRecallCard,
} from './model.ts';
import { loadRecallCards, saveRecallCards } from './storage.ts';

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

const sampleCard = {
  id: 'recall-1',
  question: '光合作用需要哪些条件？',
  answer: '光照、水和二氧化碳。',
  status: 'again',
  createdAt: '2026-12-05T00:00:00.000Z',
};

test('新建卡片默认标记为再练一次', () => {
  const card = createRecallCard('什么是主动回忆？', '主动从记忆中提取所学内容。');
  assert.equal(card.question, '什么是主动回忆？');
  assert.equal(card.answer, '主动从记忆中提取所学内容。');
  assert.equal(card.status, 'again');
  assert.ok(Number.isFinite(Date.parse(card.createdAt)));
});

test('可编辑问题和答案并保留原状态，可标记再练或已掌握', () => {
  const mastered = setRecallCardStatus([sampleCard], sampleCard.id, 'mastered');
  const edited = updateRecallCard(mastered, sampleCard.id, '修改后的问题', '修改后的答案');
  assert.equal(edited[0].question, '修改后的问题');
  assert.equal(edited[0].answer, '修改后的答案');
  assert.equal(edited[0].status, 'mastered');
  assert.equal(setRecallCardStatus(edited, sampleCard.id, 'again')[0].status, 'again');
});

test('可按 ID 删除问答卡', () => {
  assert.deepEqual(deleteRecallCard([sampleCard], sampleCard.id), []);
});

test('首次使用返回真实空列表，保存后可恢复问答卡及状态', () => {
  const storage = makeStorage();
  assert.deepEqual(loadRecallCards(storage), { cards: [], warning: null });
  const masteredCard = { ...sampleCard, status: 'mastered' };
  saveRecallCards([masteredCard], storage);
  assert.deepEqual(loadRecallCards(storage), { cards: [masteredCard], warning: null });
});

test('损坏或无效数据会返回可见警告并仅保留有效卡片', () => {
  const duplicate = { ...sampleCard, question: '重复 ID' };
  const invalid = { ...sampleCard, id: '', answer: '' };
  const result = loadRecallCards(makeStorage(JSON.stringify([sampleCard, duplicate, invalid])));
  assert.deepEqual(result.cards, [sampleCard]);
  assert.match(result.warning ?? '', /部分本地问答卡数据/);
  assert.match(loadRecallCards(makeStorage('{not json')).warning ?? '', /无法读取/);
});

test('存储读写错误不会被静默伪装', () => {
  assert.match(loadRecallCards(makeStorage(null, { failRead: true })).warning ?? '', /无法读取/);
  assert.throws(() => saveRecallCards([], makeStorage(null, { failWrite: true })), /write failed/);
});
