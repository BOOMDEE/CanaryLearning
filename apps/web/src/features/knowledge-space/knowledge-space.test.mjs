import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createKnowledgeNote,
  deleteKnowledgeNote,
  filterKnowledgeNotes,
  normalizeKnowledgeTags,
  updateKnowledgeNote,
} from './model.ts';
import { KNOWLEDGE_NOTE_STORAGE_KEY, loadKnowledgeNotes, saveKnowledgeNotes } from './storage.ts';

function makeStorage(initialValue = null, options = {}) {
  let value = initialValue;
  return {
    getItem(key) {
      if (options.failRead) throw new Error('read failed');
      assert.equal(key, KNOWLEDGE_NOTE_STORAGE_KEY);
      return value;
    },
    setItem(key, nextValue) {
      if (options.failWrite) throw new Error('write failed');
      assert.equal(key, KNOWLEDGE_NOTE_STORAGE_KEY);
      value = nextValue;
    },
  };
}

const sampleNote = {
  id: 'note-1',
  title: '一次函数的图像',
  body: '图像是一条直线。\n斜率决定倾斜方向。',
  tags: ['数学', '复习'],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
};

 test('创建笔记会整理首尾空白与重复标签，保存标题、正文和时间', () => {
  const note = createKnowledgeNote({
    title: '  物质的三态  ',
    body: '  固体、液体和气体。\n都有不同的形状与体积。  ',
    tags: ['科学', '科学', ' 复习 '],
  });
  assert.equal(note.title, '物质的三态');
  assert.equal(note.body, '固体、液体和气体。\n都有不同的形状与体积。');
  assert.deepEqual(note.tags, ['科学', '复习']);
  assert.ok(note.id.length > 0);
  assert.ok(Number.isFinite(Date.parse(note.createdAt)));
  assert.equal(note.updatedAt, note.createdAt);
});

test('编辑保留 ID 与创建时间，更新内容、标签和更新时间', () => {
  const original = { ...sampleNote, updatedAt: '2020-01-01T00:00:00.000Z' };
  const [updated] = updateKnowledgeNote([original], original.id, {
    title: '一次函数的变化',
    body: '斜率越大，直线越陡。',
    tags: ['数学', '函数'],
  });
  assert.equal(updated.id, original.id);
  assert.equal(updated.createdAt, original.createdAt);
  assert.equal(updated.title, '一次函数的变化');
  assert.equal(updated.body, '斜率越大，直线越陡。');
  assert.deepEqual(updated.tags, ['数学', '函数']);
  assert.ok(Date.parse(updated.updatedAt) > Date.parse(original.updatedAt));
});

test('可以按 ID 删除笔记；大小写不同的重复标签会合并', () => {
  assert.deepEqual(deleteKnowledgeNote([sampleNote], sampleNote.id), []);
  assert.deepEqual(normalizeKnowledgeTags(['English', 'english', '  English  ']), ['English']);
});

test('关键词分别匹配标题、正文和标签，标签筛选可与关键词组合', () => {
  const notes = [
    sampleNote,
    { ...sampleNote, id: 'note-2', title: '英语单词', body: 'Remember the new words.', tags: ['English'] },
  ];
  assert.deepEqual(filterKnowledgeNotes(notes, '函数', '').map((note) => note.id), ['note-1']);
  assert.deepEqual(filterKnowledgeNotes(notes, 'word', '').map((note) => note.id), ['note-2']);
  assert.deepEqual(filterKnowledgeNotes(notes, '复习', '').map((note) => note.id), ['note-1']);
  assert.deepEqual(filterKnowledgeNotes(notes, '', 'english').map((note) => note.id), ['note-2']);
  assert.deepEqual(filterKnowledgeNotes(notes, '单词', '数学'), []);
  assert.deepEqual(filterKnowledgeNotes(notes, '  ', '').map((note) => note.id), ['note-1', 'note-2']);
});

test('首次使用返回真实空列表，保存后刷新读取可恢复完整笔记', () => {
  const storage = makeStorage();
  assert.deepEqual(loadKnowledgeNotes(storage), { notes: [], warning: null });
  saveKnowledgeNotes([sampleNote], storage);
  assert.deepEqual(loadKnowledgeNotes(storage), { notes: [sampleNote], warning: null });
});

test('畸形笔记、重复 ID、重复标签及超限标签会被排除并给出警告', () => {
  const duplicateId = { ...sampleNote, title: '重复 ID' };
  const duplicateTags = { ...sampleNote, id: 'note-duplicate-tags', tags: ['数学', '数学'] };
  const tooManyTags = { ...sampleNote, id: 'note-too-many-tags', tags: Array.from({ length: 13 }, (_, index) => `标签${index}`) };
  const result = loadKnowledgeNotes(
    makeStorage(JSON.stringify([sampleNote, duplicateId, duplicateTags, tooManyTags, { id: '' }])),
  );
  assert.deepEqual(result.notes, [sampleNote]);
  assert.match(result.warning ?? '', /部分本地笔记数据/);
  assert.match(loadKnowledgeNotes(makeStorage('{not json')).warning ?? '', /无法读取/);
  assert.match(loadKnowledgeNotes(makeStorage(JSON.stringify({ id: 'not-an-array' }))).warning ?? '', /格式无法识别/);
});

test('本地存储读取失败显示警告，保存失败会抛给界面处理', () => {
  assert.match(loadKnowledgeNotes(makeStorage(null, { failRead: true })).warning ?? '', /无法读取/);
  assert.throws(() => saveKnowledgeNotes([], makeStorage(null, { failWrite: true })), /write failed/);
});
