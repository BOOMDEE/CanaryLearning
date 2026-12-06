import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudyTask, deleteStudyTask, toggleStudyTask } from './model.ts';
import { loadTasks, saveTasks } from './storage.ts';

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
    currentValue() {
      return value;
    },
  };
}

test('首次使用时返回真实空列表', () => {
  const result = loadTasks(makeStorage());
  assert.deepEqual(result, { tasks: [], warning: null });
});

test('任务可完成、恢复并删除', () => {
  const task = {
    id: 'task-1',
    title: '复习今天的笔记',
    completed: false,
    createdAt: '2026-12-05T00:00:00.000Z',
  };
  const completed = toggleStudyTask([task], task.id);
  assert.equal(completed[0].completed, true);
  assert.equal(toggleStudyTask(completed, task.id)[0].completed, false);
  assert.deepEqual(deleteStudyTask(completed, task.id), []);
});

test('保存后重新读取可恢复任务及其完成状态', () => {
  const storage = makeStorage();
  const task = { ...createStudyTask('整理数学笔记'), id: 'task-2', completed: true };
  saveTasks([task], storage);
  assert.deepEqual(loadTasks(storage), { tasks: [task], warning: null });
});

test('格式错误的存储数据会返回可见警告而不是静默伪造数据', () => {
  const result = loadTasks(makeStorage('{not json'));
  assert.deepEqual(result.tasks, []);
  assert.match(result.warning ?? '', /无法读取/);
});

test('畸形记录和重复 ID 会被排除并给出可见警告', () => {
  const validTask = {
    id: 'task-valid',
    title: '检查存储校验',
    completed: false,
    createdAt: '2026-12-05T00:00:00.000Z',
  };
  const duplicateTask = { ...validTask, title: '重复 ID 任务' };
  const result = loadTasks(makeStorage(JSON.stringify([validTask, duplicateTask, { id: '', title: '' }])));
  assert.deepEqual(result.tasks, [validTask]);
  assert.match(result.warning ?? '', /部分本地任务数据/);
});

test('浏览器存储写入失败会向调用方抛出以便显示错误', () => {
  assert.throws(() => saveTasks([], makeStorage(null, { failWrite: true })), /write failed/);
});
