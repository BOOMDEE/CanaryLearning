import type { StudyTask } from './model';
import { announceLocalDataChange } from '../../shared/local-data-events.ts';
import { getLearningStorage } from '../../shared/scoped-storage.ts';

export const TASK_STORAGE_KEY = 'canarylearning.learning-hub.tasks.v1';
type TaskReader = Pick<Storage, 'getItem'>;
type TaskWriter = Pick<Storage, 'setItem'>;

export interface TaskLoadResult {
  tasks: StudyTask[];
  warning: string | null;
}

export function isStudyTask(value: unknown): value is StudyTask {
  if (typeof value !== 'object' || value === null) return false;

  const task = value as Record<string, unknown>;
  return (
    typeof task.id === 'string' &&
    task.id.trim().length > 0 &&
    typeof task.title === 'string' &&
    task.title.trim().length > 0 &&
    task.title.length <= 120 &&
    typeof task.completed === 'boolean' &&
    typeof task.createdAt === 'string' &&
    Number.isFinite(Date.parse(task.createdAt))
  );
}

export function loadTasks(storage?: TaskReader): TaskLoadResult {
  try {
    const browserStorage = storage ?? getLearningStorage();
    const storedValue = browserStorage.getItem(TASK_STORAGE_KEY);

    if (storedValue === null) {
      return { tasks: [], warning: null };
    }

    const parsed: unknown = JSON.parse(storedValue);
    if (!Array.isArray(parsed)) {
      return {
        tasks: [],
        warning: '本地任务数据格式无法识别；当前列表暂为空。',
      };
    }

    const tasks: StudyTask[] = [];
    const ids = new Set<string>();
    let hasInvalidTask = false;

    for (const value of parsed) {
      if (!isStudyTask(value) || ids.has(value.id)) {
        hasInvalidTask = true;
        continue;
      }
      ids.add(value.id);
      tasks.push(value);
    }

    if (hasInvalidTask) {
      return {
        tasks,
        warning: '部分本地任务数据无法识别，列表仅显示可读取的任务。',
      };
    }

    return { tasks, warning: null };
  } catch {
    return {
      tasks: [],
      warning: '无法读取此浏览器中的任务数据；请检查浏览器存储设置后刷新重试。',
    };
  }
}

export function saveTasks(tasks: StudyTask[], storage?: TaskWriter): void {
  const browserStorage = storage ?? getLearningStorage();
  browserStorage.setItem(TASK_STORAGE_KEY, JSON.stringify(tasks));
  if (storage === undefined) announceLocalDataChange();
}
