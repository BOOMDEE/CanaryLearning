import { BACKUP_SOURCE_KEYS } from './backup.ts';
import { loadKnowledgeNotes, KNOWLEDGE_NOTE_STORAGE_KEY } from '../knowledge-space/storage.ts';
import { loadMistakes, MISTAKE_STORAGE_KEY } from '../mistakes/storage.ts';
import { loadPodcastProjects, PODCAST_PROJECTS_STORAGE_KEY } from '../podcast-studio/storage.ts';
import { loadRecallCards, RECALL_STORAGE_KEY } from '../recall/storage.ts';
import { loadTasks, TASK_STORAGE_KEY } from '../tasks/storage.ts';
import { getLearningStorage } from '../../shared/scoped-storage.ts';

type LocalDataStorageKey = (typeof BACKUP_SOURCE_KEYS)[number];
type StorageReader = Pick<Storage, 'getItem'>;

export type LocalDataHealthStatus =
  | 'empty'
  | 'valid'
  | 'warning'
  | 'invalid-json'
  | 'invalid-shape'
  | 'unreadable';

export interface LocalDataHealthEntry {
  moduleName: string;
  storageKey: LocalDataStorageKey;
  status: LocalDataHealthStatus;
  recordCount: number | null;
  segmentCount: number | null;
}

interface ModuleReadResult {
  recordCount: number;
  segmentCount?: number;
  warning: string | null;
}

interface ModuleDefinition {
  moduleName: string;
  storageKey: LocalDataStorageKey;
  fileSlug: string;
  read(storage: StorageReader): ModuleReadResult;
}

const MODULES: readonly ModuleDefinition[] = [
  {
    moduleName: 'Learning Hub · 学习任务',
    storageKey: TASK_STORAGE_KEY,
    fileSlug: 'learning-hub',
    read(storage) {
      const result = loadTasks(storage);
      return { recordCount: result.tasks.length, warning: result.warning };
    },
  },
  {
    moduleName: 'Recall Studio · 回忆卡',
    storageKey: RECALL_STORAGE_KEY,
    fileSlug: 'recall-studio',
    read(storage) {
      const result = loadRecallCards(storage);
      return { recordCount: result.cards.length, warning: result.warning };
    },
  },
  {
    moduleName: 'Mistake Book · 错题',
    storageKey: MISTAKE_STORAGE_KEY,
    fileSlug: 'mistake-book',
    read(storage) {
      const result = loadMistakes(storage);
      return { recordCount: result.entries.length, warning: result.warning };
    },
  },
  {
    moduleName: 'Knowledge Space · 笔记',
    storageKey: KNOWLEDGE_NOTE_STORAGE_KEY,
    fileSlug: 'knowledge-space',
    read(storage) {
      const result = loadKnowledgeNotes(storage);
      return { recordCount: result.notes.length, warning: result.warning };
    },
  },
  {
    moduleName: 'Podcast Studio · 播客脚本',
    storageKey: PODCAST_PROJECTS_STORAGE_KEY,
    fileSlug: 'podcast-studio',
    read(storage) {
      const result = loadPodcastProjects(storage);
      return {
        recordCount: result.projects.length,
        segmentCount: result.projects.reduce((total, project) => total + project.segments.length, 0),
        warning: result.warning,
      };
    },
  },
];

export interface LocalDataDiagnosticBackup {
  format: 'canarylearning.local-data-diagnostic-backup';
  schemaVersion: 1;
  exportedAt: string;
  moduleName: string;
  storageKey: LocalDataStorageKey;
  rawValue: string;
}

export class LocalDataDiagnosticError extends Error {
  readonly code: 'unreadable' | 'no-diagnostic-needed';

  constructor(code: 'unreadable' | 'no-diagnostic-needed') {
    super(code);
    this.name = 'LocalDataDiagnosticError';
    this.code = code;
  }
}

interface ModuleInspection {
  entry: LocalDataHealthEntry;
  rawValue: string | null;
}

function createUnreadableEntry(module: ModuleDefinition): LocalDataHealthEntry {
  return {
    moduleName: module.moduleName,
    storageKey: module.storageKey,
    status: 'unreadable',
    recordCount: null,
    segmentCount: null,
  };
}

function inspectModule(module: ModuleDefinition, storage: StorageReader): ModuleInspection {
  let rawValue: string | null;
  try {
    rawValue = storage.getItem(module.storageKey);
  } catch {
    return { entry: createUnreadableEntry(module), rawValue: null };
  }

  if (rawValue === null) {
    return {
      entry: {
        moduleName: module.moduleName,
        storageKey: module.storageKey,
        status: 'empty',
        recordCount: 0,
        segmentCount: module.storageKey === PODCAST_PROJECTS_STORAGE_KEY ? 0 : null,
      },
      rawValue,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawValue) as unknown;
  } catch {
    return {
      entry: {
        moduleName: module.moduleName,
        storageKey: module.storageKey,
        status: 'invalid-json',
        recordCount: null,
        segmentCount: null,
      },
      rawValue,
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      entry: {
        moduleName: module.moduleName,
        storageKey: module.storageKey,
        status: 'invalid-shape',
        recordCount: null,
        segmentCount: null,
      },
      rawValue,
    };
  }

  const reader: StorageReader = {
    getItem(key) {
      return key === module.storageKey ? rawValue : null;
    },
  };
  const result = module.read(reader);
  return {
    entry: {
      moduleName: module.moduleName,
      storageKey: module.storageKey,
      status: result.warning ? 'warning' : 'valid',
      recordCount: result.recordCount,
      segmentCount: result.segmentCount ?? null,
    },
    rawValue,
  };
}

function resolveStorage(storage?: StorageReader): StorageReader | null {
  if (storage) return storage;
  try {
    return getLearningStorage();
  } catch {
    return null;
  }
}

export function inspectLocalDataHealth(storage?: StorageReader): LocalDataHealthEntry[] {
  const reader = resolveStorage(storage);
  if (!reader) return MODULES.map(createUnreadableEntry);
  return MODULES.map((module) => inspectModule(module, reader).entry);
}

export function createLocalDataDiagnosticBackup(
  storageKey: LocalDataStorageKey,
  storage?: StorageReader,
  exportedAt: Date = new Date(),
): LocalDataDiagnosticBackup {
  const module = MODULES.find((candidate) => candidate.storageKey === storageKey);
  if (!module || !BACKUP_SOURCE_KEYS.some((key) => key === storageKey)) {
    throw new LocalDataDiagnosticError('unreadable');
  }

  const reader = resolveStorage(storage);
  if (!reader) throw new LocalDataDiagnosticError('unreadable');

  const inspection = inspectModule(module, reader);
  if (inspection.entry.status === 'unreadable') {
    throw new LocalDataDiagnosticError('unreadable');
  }
  if (inspection.rawValue === null) {
    throw new LocalDataDiagnosticError('no-diagnostic-needed');
  }
  if (
    inspection.entry.status !== 'warning' &&
    inspection.entry.status !== 'invalid-json' &&
    inspection.entry.status !== 'invalid-shape'
  ) {
    throw new LocalDataDiagnosticError('no-diagnostic-needed');
  }

  return {
    format: 'canarylearning.local-data-diagnostic-backup',
    schemaVersion: 1,
    exportedAt: exportedAt.toISOString(),
    moduleName: module.moduleName,
    storageKey: module.storageKey,
    rawValue: inspection.rawValue,
  };
}

export function downloadLocalDataDiagnosticBackup(backup: LocalDataDiagnosticBackup): void {
  const module = MODULES.find((candidate) => candidate.storageKey === backup.storageKey);
  if (!module || module.moduleName !== backup.moduleName) {
    throw new LocalDataDiagnosticError('unreadable');
  }

  const json = `${JSON.stringify(backup, null, 2)}\n`;
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  let link: HTMLAnchorElement | null = null;

  try {
    link = document.createElement('a');
    link.href = objectUrl;
    link.download = `canarylearning-diagnostic-${module.fileSlug}-${backup.exportedAt.slice(0, 10)}.json`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
  } finally {
    link?.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }
}
