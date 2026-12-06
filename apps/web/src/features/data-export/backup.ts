import { loadKnowledgeNotes, KNOWLEDGE_NOTE_STORAGE_KEY, isKnowledgeNote } from '../knowledge-space/storage.ts';
import type { KnowledgeNote } from '../knowledge-space/model.ts';
import { loadMistakes, MISTAKE_STORAGE_KEY, isMistakeEntry } from '../mistakes/storage.ts';
import type { MistakeEntry } from '../mistakes/model.ts';
import { loadPodcastProjects, PODCAST_PROJECTS_STORAGE_KEY } from '../podcast-studio/storage.ts';
import { isPodcastProject } from '../podcast-studio/model.ts';
import type { PodcastProject, PodcastSegment } from '../podcast-studio/model.ts';
import { loadRecallCards, RECALL_STORAGE_KEY, isRecallCard } from '../recall/storage.ts';
import type { RecallCard } from '../recall/model.ts';
import { loadTasks, TASK_STORAGE_KEY, isStudyTask } from '../tasks/storage.ts';
import type { StudyTask } from '../tasks/model.ts';
import { getLearningStorage } from '../../shared/scoped-storage.ts';

export const LOCAL_BACKUP_FORMAT = 'canarylearning.local-data-backup';
export const LOCAL_BACKUP_SCHEMA_VERSION = 2;
export const MAX_LOCAL_BACKUP_SIZE_BYTES = 5 * 1024 * 1024;

export const BACKUP_SOURCE_KEYS = [
  TASK_STORAGE_KEY,
  RECALL_STORAGE_KEY,
  MISTAKE_STORAGE_KEY,
  KNOWLEDGE_NOTE_STORAGE_KEY,
  PODCAST_PROJECTS_STORAGE_KEY,
] as const;

type BackupStorageKey = (typeof BACKUP_SOURCE_KEYS)[number];
type BackupReader = Pick<Storage, 'getItem'>;
type BackupTransactionStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface LocalBackupDataV1 {
  learningHub: { tasks: StudyTask[] };
  recallStudio: { cards: RecallCard[] };
  mistakeBook: { entries: MistakeEntry[] };
  knowledgeSpace: { notes: KnowledgeNote[] };
}

export interface LocalBackupDataV2 extends LocalBackupDataV1 {
  podcastStudio: { projects: PodcastProject[] };
}

export interface LocalBackupV1 {
  format: typeof LOCAL_BACKUP_FORMAT;
  schemaVersion: 1;
  exportedAt: string;
  data: LocalBackupDataV1;
}

export interface LocalBackupV2 {
  format: typeof LOCAL_BACKUP_FORMAT;
  schemaVersion: typeof LOCAL_BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  data: LocalBackupDataV2;
}

export type LocalBackup = LocalBackupV1 | LocalBackupV2;

export interface LocalBackupRecordCounts {
  tasks: number;
  cards: number;
  entries: number;
  notes: number;
  podcastProjects: number | null;
  podcastSegments: number | null;
}

export interface LocalBackupSnapshot {
  values: Record<BackupStorageKey, string | null>;
}

export interface LocalBackupImportPreview {
  backup: LocalBackup;
  backupCounts: LocalBackupRecordCounts;
  currentCounts: LocalBackupRecordCounts;
  snapshot: LocalBackupSnapshot;
}

export type LocalBackupImportMode = 'merge' | 'replace';

export class LocalBackupReadError extends Error {
  constructor() {
    super('CanaryLearning local data could not be read in full.');
    this.name = 'LocalBackupReadError';
  }
}

export type LocalBackupValidationCode =
  | 'too-large'
  | 'invalid-json'
  | 'not-backup'
  | 'unsupported-version'
  | 'invalid-data';

export class LocalBackupValidationError extends Error {
  readonly code: LocalBackupValidationCode;

  constructor(code: LocalBackupValidationCode) {
    super(code);
    this.name = 'LocalBackupValidationError';
    this.code = code;
  }
}

export class LocalBackupStorageError extends Error {
  readonly operation: 'read' | 'current-data';

  constructor(operation: 'read' | 'current-data') {
    super(operation);
    this.name = 'LocalBackupStorageError';
    this.operation = operation;
  }
}

export class LocalBackupChangedSincePreviewError extends Error {
  constructor() {
    super('Local data changed after the import preview.');
    this.name = 'LocalBackupChangedSincePreviewError';
  }
}

export class LocalBackupWriteError extends Error {
  readonly rollbackSucceeded: boolean;

  constructor(rollbackSucceeded: boolean) {
    super('Local backup import write failed.');
    this.name = 'LocalBackupWriteError';
    this.rollbackSucceeded = rollbackSucceeded;
  }
}

function hasExactKeys(value: unknown, expectedKeys: readonly string[]): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const actualKeys = Object.keys(value);
  return (
    actualKeys.length === expectedKeys.length &&
    expectedKeys.every((key) => Object.hasOwn(value, key)) &&
    actualKeys.every((key) => expectedKeys.includes(key))
  );
}

function validateRecords<T>(
  value: unknown,
  expectedKeys: readonly string[],
  isValidRecord: (record: unknown) => record is T,
): T[] {
  if (!Array.isArray(value)) throw new LocalBackupValidationError('invalid-data');

  const ids = new Set<string>();
  for (const record of value) {
    if (!hasExactKeys(record, expectedKeys) || !isValidRecord(record)) {
      throw new LocalBackupValidationError('invalid-data');
    }
    const id = record.id;
    if (typeof id !== 'string' || ids.has(id)) {
      throw new LocalBackupValidationError('invalid-data');
    }
    ids.add(id);
  }

  return value as T[];
}

function validateCoreData(data: Record<string, unknown>): void {
  const learningHub = data.learningHub;
  const recallStudio = data.recallStudio;
  const mistakeBook = data.mistakeBook;
  const knowledgeSpace = data.knowledgeSpace;
  if (
    !hasExactKeys(learningHub, ['tasks']) ||
    !hasExactKeys(recallStudio, ['cards']) ||
    !hasExactKeys(mistakeBook, ['entries']) ||
    !hasExactKeys(knowledgeSpace, ['notes'])
  ) {
    throw new LocalBackupValidationError('invalid-data');
  }

  validateRecords(learningHub.tasks, ['id', 'title', 'completed', 'createdAt'], isStudyTask);
  validateRecords(
    recallStudio.cards,
    ['id', 'question', 'answer', 'status', 'createdAt'],
    isRecallCard,
  );
  validateRecords(
    mistakeBook.entries,
    ['id', 'question', 'ownAnswer', 'correctAnswer', 'knowledgePoint', 'reason', 'status', 'createdAt'],
    isMistakeEntry,
  );
  validateRecords(
    knowledgeSpace.notes,
    ['id', 'title', 'body', 'tags', 'createdAt', 'updatedAt'],
    isKnowledgeNote,
  );
}

function validateLocalBackup(value: unknown): LocalBackup {
  if (!hasExactKeys(value, ['format', 'schemaVersion', 'exportedAt', 'data'])) {
    throw new LocalBackupValidationError('not-backup');
  }

  if (value.format !== LOCAL_BACKUP_FORMAT) {
    throw new LocalBackupValidationError('not-backup');
  }
  if (value.schemaVersion !== 1 && value.schemaVersion !== LOCAL_BACKUP_SCHEMA_VERSION) {
    throw new LocalBackupValidationError('unsupported-version');
  }
  if (typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt))) {
    throw new LocalBackupValidationError('not-backup');
  }

  const isV2 = value.schemaVersion === LOCAL_BACKUP_SCHEMA_VERSION;
  const expectedDataKeys = isV2
    ? ['learningHub', 'recallStudio', 'mistakeBook', 'knowledgeSpace', 'podcastStudio']
    : ['learningHub', 'recallStudio', 'mistakeBook', 'knowledgeSpace'];
  if (!hasExactKeys(value.data, expectedDataKeys)) {
    throw new LocalBackupValidationError('invalid-data');
  }

  validateCoreData(value.data);
  if (isV2) {
    const podcastStudio = value.data.podcastStudio;
    if (!hasExactKeys(podcastStudio, ['projects'])) {
      throw new LocalBackupValidationError('invalid-data');
    }
    validateRecords(
      podcastStudio.projects,
      ['id', 'title', 'createdAt', 'updatedAt', 'segments'],
      isPodcastProject,
    );
  }
  return value as unknown as LocalBackup;
}

export function parseLocalBackup(jsonText: string): LocalBackup {
  if (new TextEncoder().encode(jsonText).byteLength > MAX_LOCAL_BACKUP_SIZE_BYTES) {
    throw new LocalBackupValidationError('too-large');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText) as unknown;
  } catch {
    throw new LocalBackupValidationError('invalid-json');
  }

  return validateLocalBackup(parsed);
}

function readBackupData(storage: BackupReader): LocalBackupDataV2 {
  const taskResult = loadTasks(storage);
  const recallResult = loadRecallCards(storage);
  const mistakeResult = loadMistakes(storage);
  const knowledgeResult = loadKnowledgeNotes(storage);
  const podcastResult = loadPodcastProjects(storage);

  if (
    taskResult.warning ||
    recallResult.warning ||
    mistakeResult.warning ||
    knowledgeResult.warning ||
    podcastResult.warning
  ) {
    throw new LocalBackupReadError();
  }

  return {
    learningHub: {
      tasks: taskResult.tasks.map(({ id, title, completed, createdAt }) => ({
        id,
        title,
        completed,
        createdAt,
      })),
    },
    recallStudio: {
      cards: recallResult.cards.map(({ id, question, answer, status, createdAt }) => ({
        id,
        question,
        answer,
        status,
        createdAt,
      })),
    },
    mistakeBook: {
      entries: mistakeResult.entries.map(
        ({ id, question, ownAnswer, correctAnswer, knowledgePoint, reason, status, createdAt }) => ({
          id,
          question,
          ownAnswer,
          correctAnswer,
          knowledgePoint,
          reason,
          status,
          createdAt,
        }),
      ),
    },
    knowledgeSpace: {
      notes: knowledgeResult.notes.map(({ id, title, body, tags, createdAt, updatedAt }) => ({
        id,
        title,
        body,
        tags: [...tags],
        createdAt,
        updatedAt,
      })),
    },
    podcastStudio: {
      projects: podcastResult.projects.map(({ id, title, createdAt, updatedAt, segments }) => ({
        id,
        title,
        createdAt,
        updatedAt,
        segments: segments.map(({ id: segmentId, title: segmentTitle, body }) => ({
          id: segmentId,
          title: segmentTitle,
          body,
        })),
      })),
    },
  };
}

function countCoreRecords(data: LocalBackupDataV1): Pick<LocalBackupRecordCounts, 'tasks' | 'cards' | 'entries' | 'notes'> {
  return {
    tasks: data.learningHub.tasks.length,
    cards: data.recallStudio.cards.length,
    entries: data.mistakeBook.entries.length,
    notes: data.knowledgeSpace.notes.length,
  };
}

function countCurrentData(data: LocalBackupDataV2): LocalBackupRecordCounts {
  return {
    ...countCoreRecords(data),
    podcastProjects: data.podcastStudio.projects.length,
    podcastSegments: data.podcastStudio.projects.reduce((total, project) => total + project.segments.length, 0),
  };
}

function countBackupData(backup: LocalBackup): LocalBackupRecordCounts {
  if (backup.schemaVersion === 1) {
    return {
      ...countCoreRecords(backup.data),
      podcastProjects: null,
      podcastSegments: null,
    };
  }
  return countCurrentData(backup.data);
}

function readLocalSnapshot(storage: BackupTransactionStorage): LocalBackupSnapshot {
  const values = {} as Record<BackupStorageKey, string | null>;
  try {
    for (const key of BACKUP_SOURCE_KEYS) values[key] = storage.getItem(key);
  } catch {
    throw new LocalBackupStorageError('read');
  }
  return { values };
}

function createSnapshotReader(snapshot: LocalBackupSnapshot): BackupReader {
  return {
    getItem(key: string): string | null {
      if (!BACKUP_SOURCE_KEYS.some((allowedKey) => allowedKey === key)) {
        throw new LocalBackupStorageError('read');
      }
      return snapshot.values[key as BackupStorageKey];
    },
  };
}

function readCurrentData(snapshot: LocalBackupSnapshot): LocalBackupDataV2 {
  try {
    return readBackupData(createSnapshotReader(snapshot));
  } catch {
    throw new LocalBackupStorageError('current-data');
  }
}

function snapshotsMatch(left: LocalBackupSnapshot, right: LocalBackupSnapshot): boolean {
  return BACKUP_SOURCE_KEYS.every((key) => left.values[key] === right.values[key]);
}

export function previewLocalBackupImport(
  backup: LocalBackup,
  storage: BackupTransactionStorage = getLearningStorage(),
): LocalBackupImportPreview {
  const validatedBackup = validateLocalBackup(backup);
  const snapshot = readLocalSnapshot(storage);
  const currentData = readCurrentData(snapshot);
  return {
    backup: validatedBackup,
    backupCounts: countBackupData(validatedBackup),
    currentCounts: countCurrentData(currentData),
    snapshot,
  };
}

function mergeRecordsById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const ids = new Set(current.map((record) => record.id));
  return [...current, ...incoming.filter((record) => !ids.has(record.id))];
}

function mergePodcastProjects(current: PodcastProject[], incoming: PodcastProject[]): PodcastProject[] {
  const incomingById = new Map(incoming.map((project) => [project.id, project]));
  const currentIds = new Set(current.map((project) => project.id));
  const mergedCurrent = current.map((project) => {
    const incomingProject = incomingById.get(project.id);
    if (!incomingProject) return project;
    return {
      ...project,
      segments: mergeRecordsById<PodcastSegment>(project.segments, incomingProject.segments),
    };
  });
  return [...mergedCurrent, ...incoming.filter((project) => !currentIds.has(project.id))];
}

function mergeBackupData(current: LocalBackupDataV2, incoming: LocalBackup): LocalBackupDataV2 {
  return {
    learningHub: {
      tasks: mergeRecordsById(current.learningHub.tasks, incoming.data.learningHub.tasks),
    },
    recallStudio: {
      cards: mergeRecordsById(current.recallStudio.cards, incoming.data.recallStudio.cards),
    },
    mistakeBook: {
      entries: mergeRecordsById(current.mistakeBook.entries, incoming.data.mistakeBook.entries),
    },
    knowledgeSpace: {
      notes: mergeRecordsById(current.knowledgeSpace.notes, incoming.data.knowledgeSpace.notes),
    },
    podcastStudio: {
      projects:
        incoming.schemaVersion === 2
          ? mergePodcastProjects(current.podcastStudio.projects, incoming.data.podcastStudio.projects)
          : current.podcastStudio.projects,
    },
  };
}

function serializeDataByKey(data: LocalBackupDataV2): Record<BackupStorageKey, string> {
  return {
    [TASK_STORAGE_KEY]: JSON.stringify(data.learningHub.tasks),
    [RECALL_STORAGE_KEY]: JSON.stringify(data.recallStudio.cards),
    [MISTAKE_STORAGE_KEY]: JSON.stringify(data.mistakeBook.entries),
    [KNOWLEDGE_NOTE_STORAGE_KEY]: JSON.stringify(data.knowledgeSpace.notes),
    [PODCAST_PROJECTS_STORAGE_KEY]: JSON.stringify(data.podcastStudio.projects),
  };
}

function prepareNextValues(
  backup: LocalBackup,
  currentData: LocalBackupDataV2,
  currentSnapshot: LocalBackupSnapshot,
  mode: LocalBackupImportMode,
): Record<BackupStorageKey, string | null> {
  let nextData: LocalBackupDataV2;
  if (mode === 'merge') {
    nextData = mergeBackupData(currentData, backup);
  } else {
    nextData = {
      learningHub: backup.data.learningHub,
      recallStudio: backup.data.recallStudio,
      mistakeBook: backup.data.mistakeBook,
      knowledgeSpace: backup.data.knowledgeSpace,
      podcastStudio:
        backup.schemaVersion === 2
          ? backup.data.podcastStudio
          : currentData.podcastStudio,
    };
  }

  const nextValues: Record<BackupStorageKey, string | null> = serializeDataByKey(nextData);
  if (backup.schemaVersion === 1) {
    // A v1 file has no Podcast Studio data. Preserve its exact stored value, including null.
    nextValues[PODCAST_PROJECTS_STORAGE_KEY] = currentSnapshot.values[PODCAST_PROJECTS_STORAGE_KEY];
  }
  return nextValues;
}

function writeStorageValue(
  storage: BackupTransactionStorage,
  key: BackupStorageKey,
  value: string | null,
): void {
  if (value === null) storage.removeItem(key);
  else storage.setItem(key, value);
}

export function commitLocalBackupImport(
  preview: LocalBackupImportPreview,
  mode: LocalBackupImportMode,
  storage: BackupTransactionStorage = getLearningStorage(),
): void {
  const backup = validateLocalBackup(preview.backup);
  const currentSnapshot = readLocalSnapshot(storage);
  if (!snapshotsMatch(currentSnapshot, preview.snapshot)) {
    throw new LocalBackupChangedSincePreviewError();
  }

  const currentData = readCurrentData(currentSnapshot);
  const nextValues = prepareNextValues(backup, currentData, currentSnapshot, mode);
  const attemptedKeys: BackupStorageKey[] = [];

  try {
    for (const key of BACKUP_SOURCE_KEYS) {
      attemptedKeys.push(key);
      writeStorageValue(storage, key, nextValues[key]);
    }
  } catch {
    let rollbackSucceeded = true;
    for (const key of attemptedKeys.reverse()) {
      try {
        writeStorageValue(storage, key, currentSnapshot.values[key]);
      } catch {
        rollbackSucceeded = false;
      }
    }
    throw new LocalBackupWriteError(rollbackSucceeded);
  }
}

export function createLocalBackup(
  storage: BackupReader = getLearningStorage(),
  exportedAt: Date = new Date(),
): LocalBackupV2 {
  return {
    format: LOCAL_BACKUP_FORMAT,
    schemaVersion: LOCAL_BACKUP_SCHEMA_VERSION,
    exportedAt: exportedAt.toISOString(),
    data: readBackupData(storage),
  };
}

export function countLocalBackupRecords(storage: BackupReader = getLearningStorage()): number {
  const data = readBackupData(storage);
  const counts = countCurrentData(data);
  return (
    counts.tasks +
    counts.cards +
    counts.entries +
    counts.notes +
    (counts.podcastProjects ?? 0) +
    (counts.podcastSegments ?? 0)
  );
}

export function downloadLocalBackup(backup: LocalBackupV2): void {
  const json = `${JSON.stringify(backup, null, 2)}\n`;
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  let link: HTMLAnchorElement | null = null;

  try {
    link = document.createElement('a');
    link.href = objectUrl;
    link.download = `canarylearning-backup-${backup.exportedAt.slice(0, 10)}.json`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
  } finally {
    link?.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }
}
