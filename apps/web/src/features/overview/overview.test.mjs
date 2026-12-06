import assert from 'node:assert/strict';
import test from 'node:test';
import { createLearningOverviewQueues, OVERVIEW_PREVIEW_LIMIT } from './model.ts';

const tasks = Array.from({ length: 4 }, (_, index) => ({
  id: `task-${index + 1}`,
  title: `任务 ${index + 1}`,
  completed: index === 3,
  createdAt: '2026-12-05T00:00:00.000Z',
}));

const recallCards = [
  { id: 'recall-1', question: '待再练卡片', answer: '答案', status: 'again', createdAt: '2026-12-05T00:00:00.000Z' },
  { id: 'recall-2', question: '已掌握卡片', answer: '答案', status: 'mastered', createdAt: '2026-12-05T00:00:00.000Z' },
];

const mistakes = [
  {
    id: 'mistake-1',
    question: '待复习错题',
    ownAnswer: '自己的答案',
    correctAnswer: '正确答案',
    knowledgePoint: '知识点',
    reason: null,
    status: 'needs-review',
    createdAt: '2026-12-05T00:00:00.000Z',
  },
  {
    id: 'mistake-2',
    question: '已复习错题',
    ownAnswer: '自己的答案',
    correctAnswer: '正确答案',
    knowledgePoint: '知识点',
    reason: null,
    status: 'reviewed',
    createdAt: '2026-12-05T00:00:00.000Z',
  },
];

function makeOverview(overrides = {}) {
  return createLearningOverviewQueues({
    tasks,
    recallCards,
    mistakes,
    taskWarning: null,
    recallWarning: null,
    mistakeWarning: null,
    ...overrides,
  });
}

test('只汇总真实的未完成任务、标记再练的卡片和待复习错题', () => {
  const overview = makeOverview();

  assert.equal(overview.tasks.count, 3);
  assert.deepEqual(overview.tasks.items.map((task) => task.id), ['task-1', 'task-2', 'task-3']);
  assert.equal(overview.recallCards.count, 1);
  assert.deepEqual(overview.recallCards.items.map((card) => card.id), ['recall-1']);
  assert.equal(overview.mistakes.count, 1);
  assert.deepEqual(overview.mistakes.items.map((entry) => entry.id), ['mistake-1']);
  assert.equal(overview.tasks.remaining, 0);
});

test('超过预览上限时只呈现首批条目并保留真实剩余数量与读取警告', () => {
  const pendingTasks = tasks.map((task) => ({ ...task, completed: false }));
  const overview = makeOverview({
    tasks: pendingTasks,
    taskWarning: '部分本地任务数据无法识别。',
  });

  assert.equal(overview.tasks.count, 4);
  assert.equal(overview.tasks.items.length, OVERVIEW_PREVIEW_LIMIT);
  assert.equal(overview.tasks.remaining, 4 - OVERVIEW_PREVIEW_LIMIT);
  assert.equal(overview.tasks.warning, '部分本地任务数据无法识别。');
  assert.equal(tasks.length, 4);
});

test('无记录时保留真实零值与无警告状态，不生成演示条目', () => {
  const overview = createLearningOverviewQueues({
    tasks: [],
    recallCards: [],
    mistakes: [],
    taskWarning: null,
    recallWarning: null,
    mistakeWarning: null,
  });

  assert.deepEqual(overview, {
    tasks: { count: 0, items: [], remaining: 0, warning: null },
    recallCards: { count: 0, items: [], remaining: 0, warning: null },
    mistakes: { count: 0, items: [], remaining: 0, warning: null },
  });
});
