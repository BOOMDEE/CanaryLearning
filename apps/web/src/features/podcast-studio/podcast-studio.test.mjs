import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPodcastScript,
  createPodcastProject,
  createPodcastSegment,
  deletePodcastProject,
  deletePodcastSegment,
  isPodcastProject,
  isPodcastSegment,
  movePodcastSegment,
  updatePodcastProject,
  updatePodcastProjectSegments,
  updatePodcastSegment,
} from './model.ts';
import { loadPodcastProjects, PODCAST_PROJECTS_STORAGE_KEY, savePodcastProjects } from './storage.ts';

function makeStorage(initialValue = null, options = {}) {
  let value = initialValue;
  return {
    getItem(key) {
      if (options.failRead) throw new Error('read failed');
      assert.equal(key, PODCAST_PROJECTS_STORAGE_KEY);
      return value;
    },
    setItem(key, nextValue) {
      if (options.failWrite) throw new Error('write failed');
      assert.equal(key, PODCAST_PROJECTS_STORAGE_KEY);
      value = nextValue;
    },
    readValue() {
      return value;
    },
  };
}

const sampleProject = {
  id: 'project-1',
  title: '一次函数复习',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  segments: [
    { id: 'segment-1', title: '开场', body: '今天复习一次函数。' },
    { id: 'segment-2', title: '核心概念', body: '一次函数的图像是一条直线。' },
  ],
};

test('新建项目会整理标题并以真实空段落开始', () => {
  const project = createPodcastProject({ title: '  函数复习  ' });
  assert.equal(project.title, '函数复习');
  assert.deepEqual(project.segments, []);
  assert.ok(project.id.length > 0);
  assert.ok(Number.isFinite(Date.parse(project.createdAt)));
  assert.equal(project.updatedAt, project.createdAt);
});

test('项目可编辑和删除；编辑保留 ID、创建时间与现有段落', () => {
  const [updated] = updatePodcastProject([sampleProject], sampleProject.id, { title: '代数复习' });
  assert.equal(updated.id, sampleProject.id);
  assert.equal(updated.createdAt, sampleProject.createdAt);
  assert.equal(updated.title, '代数复习');
  assert.deepEqual(updated.segments, sampleProject.segments);
  assert.ok(Number.isFinite(Date.parse(updated.updatedAt)));
  assert.deepEqual(deletePodcastProject([sampleProject], sampleProject.id), []);
});

test('段落可新建、编辑、删除并保持文本顺序可控', () => {
  const created = createPodcastSegment({ title: '  例题  ', body: '  先观察图像。  ' });
  assert.equal(created.title, '例题');
  assert.equal(created.body, '先观察图像。');
  const updated = updatePodcastSegment([sampleProject.segments[0]], 'segment-1', {
    title: '新的开场',
    body: '重新整理后的内容。',
  });
  assert.deepEqual(updated[0], { id: 'segment-1', title: '新的开场', body: '重新整理后的内容。' });
  assert.deepEqual(deletePodcastSegment(sampleProject.segments, 'segment-1'), [sampleProject.segments[1]]);

  const movedUp = movePodcastSegment(sampleProject.segments, 'segment-2', 'up');
  assert.deepEqual(movedUp.map((segment) => segment.id), ['segment-2', 'segment-1']);
  const movedDown = movePodcastSegment(movedUp, 'segment-2', 'down');
  assert.deepEqual(movedDown.map((segment) => segment.id), ['segment-1', 'segment-2']);
  assert.equal(movePodcastSegment(sampleProject.segments, 'segment-1', 'up'), sampleProject.segments);
  assert.equal(movePodcastSegment(sampleProject.segments, 'missing', 'down'), sampleProject.segments);
});

test('更新项目段落时生成新列表且不改变原数据', () => {
  const nextSegments = [sampleProject.segments[1], sampleProject.segments[0]];
  const [updated] = updatePodcastProjectSegments([sampleProject], sampleProject.id, nextSegments);
  assert.deepEqual(updated.segments, nextSegments);
  assert.deepEqual(sampleProject.segments.map((segment) => segment.id), ['segment-1', 'segment-2']);
  assert.ok(Number.isFinite(Date.parse(updated.updatedAt)));
});

test('完整脚本按项目标题、段落标题和段落正文顺序拼接', () => {
  assert.equal(
    buildPodcastScript(sampleProject),
    '# 一次函数复习\n\n## 开场\n\n今天复习一次函数。\n\n## 核心概念\n\n一次函数的图像是一条直线。',
  );
});

test('运行时校验拒绝缺字段、多余字段、空文本与重复段落 ID', () => {
  assert.equal(isPodcastSegment(sampleProject.segments[0]), true);
  assert.equal(isPodcastSegment({ ...sampleProject.segments[0], extra: true }), false);
  assert.equal(isPodcastSegment({ ...sampleProject.segments[0], body: '  ' }), false);
  assert.equal(isPodcastProject(sampleProject), true);
  assert.equal(isPodcastProject({ ...sampleProject, extra: true }), false);
  assert.equal(isPodcastProject({ ...sampleProject, segments: [sampleProject.segments[0], sampleProject.segments[0]] }), false);
});

test('首次使用是空状态，保存后可从独立版本化键恢复项目和段落', () => {
  const storage = makeStorage();
  assert.deepEqual(loadPodcastProjects(storage), { projects: [], warning: null });
  savePodcastProjects([sampleProject], storage);
  assert.equal(PODCAST_PROJECTS_STORAGE_KEY, 'canarylearning.podcast-studio.projects.v1');
  assert.deepEqual(loadPodcastProjects(storage), { projects: [sampleProject], warning: null });
  assert.deepEqual(JSON.parse(storage.readValue()), [sampleProject]);
});

test('畸形 JSON、错误顶层结构、无效项目和重复 ID 会显示警告', () => {
  assert.match(loadPodcastProjects(makeStorage('{not json')).warning ?? '', /无法读取/);
  assert.match(loadPodcastProjects(makeStorage(JSON.stringify({ project: sampleProject }))).warning ?? '', /格式无法识别/);
  const invalid = { ...sampleProject, title: '' };
  const partial = loadPodcastProjects(makeStorage(JSON.stringify([sampleProject, invalid])));
  assert.deepEqual(partial.projects, [sampleProject]);
  assert.match(partial.warning ?? '', /暂不能编辑或保存/);
  const duplicate = { ...sampleProject, title: '另一个同 ID 项目' };
  const duplicateResult = loadPodcastProjects(makeStorage(JSON.stringify([sampleProject, duplicate])));
  assert.deepEqual(duplicateResult.projects, [sampleProject]);
  assert.match(duplicateResult.warning ?? '', /无法识别/);
});

test('本地存储读取失败可见，写入失败会抛出供界面反馈', () => {
  assert.match(loadPodcastProjects(makeStorage(null, { failRead: true })).warning ?? '', /无法读取/);
  assert.throws(() => savePodcastProjects([], makeStorage(null, { failWrite: true })), /write failed/);
});
