import { announceLocalDataChange } from '../../shared/local-data-events.ts';
import { isPodcastProject, type PodcastProject } from './model.ts';
import { getLearningStorage } from '../../shared/scoped-storage.ts';

export const PODCAST_PROJECTS_STORAGE_KEY = 'canarylearning.podcast-studio.projects.v1';

type PodcastStorageReader = Pick<Storage, 'getItem'>;
type PodcastStorageWriter = Pick<Storage, 'setItem'>;

export interface PodcastProjectsLoadResult {
  projects: PodcastProject[];
  warning: string | null;
}

export function loadPodcastProjects(storage?: PodcastStorageReader): PodcastProjectsLoadResult {
  try {
    const browserStorage = storage ?? getLearningStorage();
    const storedValue = browserStorage.getItem(PODCAST_PROJECTS_STORAGE_KEY);
    if (storedValue === null) return { projects: [], warning: null };

    const parsed: unknown = JSON.parse(storedValue);
    if (!Array.isArray(parsed)) {
      return { projects: [], warning: '本地播客脚本数据格式无法识别；当前列表暂为空。' };
    }

    const projects: PodcastProject[] = [];
    const ids = new Set<string>();
    let hasInvalidProject = false;
    for (const value of parsed) {
      if (!isPodcastProject(value) || ids.has(value.id)) {
        hasInvalidProject = true;
        continue;
      }
      ids.add(value.id);
      projects.push(value);
    }

    if (hasInvalidProject) {
      return {
        projects,
        warning: '部分本地播客脚本数据无法识别。为避免覆盖不可读取内容，当前暂不能编辑或保存。',
      };
    }
    return { projects, warning: null };
  } catch {
    return {
      projects: [],
      warning: '无法读取此浏览器中的播客脚本数据；请检查浏览器存储设置后刷新重试。',
    };
  }
}

export function savePodcastProjects(
  projects: PodcastProject[],
  storage?: PodcastStorageWriter,
): void {
  const browserStorage = storage ?? getLearningStorage();
  browserStorage.setItem(PODCAST_PROJECTS_STORAGE_KEY, JSON.stringify(projects));
  if (storage === undefined) announceLocalDataChange();
}
