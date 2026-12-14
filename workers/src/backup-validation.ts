export const CLOUD_BACKUP_FORMAT = 'canarylearning.local-data-backup';
export const CLOUD_BACKUP_SCHEMA_VERSION = 2;
export const MAX_CLOUD_BACKUP_SIZE_BYTES = 5 * 1024 * 1024;

export interface CloudBackupV2 {
  format: typeof CLOUD_BACKUP_FORMAT;
  schemaVersion: typeof CLOUD_BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  data: {
    learningHub: { tasks: unknown[] };
    recallStudio: { cards: unknown[] };
    mistakeBook: { entries: unknown[] };
    knowledgeSpace: { notes: unknown[] };
    podcastStudio: { projects: unknown[] };
  };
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

function isText(value: unknown, maximum: number, allowEmpty = false): value is string {
  return (
    typeof value === 'string' &&
    value.length <= maximum &&
    (allowEmpty || value.trim().length > 0)
  );
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isRecordId(value: unknown): value is string {
  return isText(value, MAX_CLOUD_BACKUP_SIZE_BYTES);
}

function hasUniqueIds(records: readonly Record<string, unknown>[]): boolean {
  const ids = records.map((record) => record.id);
  return ids.every((id) => typeof id === 'string' && id.trim().length > 0) &&
    new Set(ids).size === ids.length;
}

function isTask(value: unknown): value is Record<string, unknown> {
  return (
    hasExactKeys(value, ['id', 'title', 'completed', 'createdAt']) &&
    isRecordId(value.id) &&
    isText(value.title, 120) &&
    typeof value.completed === 'boolean' &&
    isDate(value.createdAt)
  );
}

function isRecallCard(value: unknown): value is Record<string, unknown> {
  return (
    hasExactKeys(value, ['id', 'question', 'answer', 'status', 'createdAt']) &&
    isRecordId(value.id) &&
    isText(value.question, 240) &&
    isText(value.answer, 2400) &&
    (value.status === 'again' || value.status === 'mastered') &&
    isDate(value.createdAt)
  );
}

const MISTAKE_REASONS = new Set([
  'concept-gap',
  'careless',
  'calculation',
  'memory-gap',
  'misread',
  'other',
]);

function isMistakeEntry(value: unknown): value is Record<string, unknown> {
  return (
    hasExactKeys(value, [
      'id',
      'question',
      'ownAnswer',
      'correctAnswer',
      'knowledgePoint',
      'reason',
      'status',
      'createdAt',
    ]) &&
    isRecordId(value.id) &&
    isText(value.question, 1200) &&
    isText(value.ownAnswer, 2400) &&
    isText(value.correctAnswer, 2400) &&
    isText(value.knowledgePoint, 160) &&
    (value.reason === null || (typeof value.reason === 'string' && MISTAKE_REASONS.has(value.reason))) &&
    (value.status === 'needs-review' || value.status === 'reviewed') &&
    isDate(value.createdAt)
  );
}

function isKnowledgeNote(value: unknown): value is Record<string, unknown> {
  if (
    !hasExactKeys(value, ['id', 'title', 'body', 'tags', 'createdAt', 'updatedAt']) ||
    !isText(value.id, 200) ||
    !isText(value.title, 120) ||
    !isText(value.body, 12000) ||
    !Array.isArray(value.tags) ||
    value.tags.length > 12 ||
    !value.tags.every((tag) =>
      isText(tag, 32) && tag === tag.trim()
    ) ||
    !isDate(value.createdAt) ||
    !isDate(value.updatedAt)
  ) {
    return false;
  }
  const normalizedTags = (value.tags as string[]).map((tag) => tag.toLocaleLowerCase());
  return new Set(normalizedTags).size === normalizedTags.length;
}

function isPodcastSegment(value: unknown): value is Record<string, unknown> {
  return (
    hasExactKeys(value, ['id', 'title', 'body']) &&
    isRecordId(value.id) &&
    isText(value.title, 120) &&
    value.title === value.title.trim() &&
    isText(value.body, 20000)
  );
}

function isPodcastProject(value: unknown): value is Record<string, unknown> {
  if (
    !hasExactKeys(value, ['id', 'title', 'createdAt', 'updatedAt', 'segments']) ||
    !isRecordId(value.id) ||
    !isText(value.title, 120) ||
    value.title !== value.title.trim() ||
    !isDate(value.createdAt) ||
    !isDate(value.updatedAt) ||
    !Array.isArray(value.segments) ||
    !value.segments.every(isPodcastSegment)
  ) {
    return false;
  }
  return hasUniqueIds(value.segments as Record<string, unknown>[]);
}

function isRecordArray<T extends Record<string, unknown>>(
  value: unknown,
  validator: (entry: unknown) => entry is T,
): value is T[] {
  return Array.isArray(value) && value.every(validator) && hasUniqueIds(value);
}

export function isCloudBackupV2(value: unknown): value is CloudBackupV2 {
  if (
    !hasExactKeys(value, ['format', 'schemaVersion', 'exportedAt', 'data']) ||
    value.format !== CLOUD_BACKUP_FORMAT ||
    value.schemaVersion !== CLOUD_BACKUP_SCHEMA_VERSION ||
    !isDate(value.exportedAt) ||
    !hasExactKeys(value.data, [
      'learningHub',
      'recallStudio',
      'mistakeBook',
      'knowledgeSpace',
      'podcastStudio',
    ])
  ) {
    return false;
  }

  const data = value.data;
  return (
    hasExactKeys(data.learningHub, ['tasks']) &&
    isRecordArray(data.learningHub.tasks, isTask) &&
    hasExactKeys(data.recallStudio, ['cards']) &&
    isRecordArray(data.recallStudio.cards, isRecallCard) &&
    hasExactKeys(data.mistakeBook, ['entries']) &&
    isRecordArray(data.mistakeBook.entries, isMistakeEntry) &&
    hasExactKeys(data.knowledgeSpace, ['notes']) &&
    isRecordArray(data.knowledgeSpace.notes, isKnowledgeNote) &&
    hasExactKeys(data.podcastStudio, ['projects']) &&
    isRecordArray(data.podcastStudio.projects, isPodcastProject)
  );
}

export function getCloudObjectKey(userId: string, revision: number): string {
  return `users/${userId}/snapshots/${revision}-${crypto.randomUUID()}.json`;
}
