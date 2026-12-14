import {
  MAX_MISTAKE_ANSWER_LENGTH,
  MAX_MISTAKE_KNOWLEDGE_LENGTH,
  MAX_MISTAKE_QUESTION_LENGTH,
  MISTAKE_REASON_LABELS,
  type MistakeEntry,
} from './model.ts';
import { announceLocalDataChange } from '../../shared/local-data-events.ts';
import { getLearningStorage } from '../../shared/scoped-storage.ts';

export const MISTAKE_STORAGE_KEY = 'canarylearning.mistake-book.entries.v1';
type MistakeReader = Pick<Storage, 'getItem'>;
type MistakeWriter = Pick<Storage, 'setItem'>;

export interface MistakeLoadResult {
  entries: MistakeEntry[];
  warning: string | null;
}

function isMistakeReason(value: unknown): value is keyof typeof MISTAKE_REASON_LABELS {
  return typeof value === 'string' && Object.hasOwn(MISTAKE_REASON_LABELS, value);
}

export function isMistakeEntry(value: unknown): value is MistakeEntry {
  if (typeof value !== 'object' || value === null) return false;

  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    entry.id.trim().length > 0 &&
    typeof entry.question === 'string' &&
    entry.question.trim().length > 0 &&
    entry.question.length <= MAX_MISTAKE_QUESTION_LENGTH &&
    typeof entry.ownAnswer === 'string' &&
    entry.ownAnswer.trim().length > 0 &&
    entry.ownAnswer.length <= MAX_MISTAKE_ANSWER_LENGTH &&
    typeof entry.correctAnswer === 'string' &&
    entry.correctAnswer.trim().length > 0 &&
    entry.correctAnswer.length <= MAX_MISTAKE_ANSWER_LENGTH &&
    typeof entry.knowledgePoint === 'string' &&
    entry.knowledgePoint.trim().length > 0 &&
    entry.knowledgePoint.length <= MAX_MISTAKE_KNOWLEDGE_LENGTH &&
    (entry.reason === null || isMistakeReason(entry.reason)) &&
    (entry.status === 'needs-review' || entry.status === 'reviewed') &&
    typeof entry.createdAt === 'string' &&
    Number.isFinite(Date.parse(entry.createdAt))
  );
}

export function loadMistakes(storage?: MistakeReader): MistakeLoadResult {
  try {
    const browserStorage = storage ?? getLearningStorage();
    const storedValue = browserStorage.getItem(MISTAKE_STORAGE_KEY);

    if (storedValue === null) {
      return { entries: [], warning: null };
    }

    const parsed: unknown = JSON.parse(storedValue);
    if (!Array.isArray(parsed)) {
      return { entries: [], warning: '本地错题数据格式无法识别；当前列表暂为空。' };
    }

    const entries: MistakeEntry[] = [];
    const ids = new Set<string>();
    let hasInvalidEntry = false;

    for (const value of parsed) {
      if (!isMistakeEntry(value) || ids.has(value.id)) {
        hasInvalidEntry = true;
        continue;
      }
      ids.add(value.id);
      entries.push(value);
    }

    if (hasInvalidEntry) {
      return {
        entries,
        warning: '部分本地错题数据无法识别，仅显示可读取的记录。',
      };
    }

    return { entries, warning: null };
  } catch {
    return {
      entries: [],
      warning: '无法读取此浏览器中的错题数据；请检查浏览器存储设置后刷新重试。',
    };
  }
}

export function saveMistakes(entries: MistakeEntry[], storage?: MistakeWriter): void {
  const browserStorage = storage ?? getLearningStorage();
  browserStorage.setItem(MISTAKE_STORAGE_KEY, JSON.stringify(entries));
  if (storage === undefined) announceLocalDataChange();
}
