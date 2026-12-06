import {
  MAX_KNOWLEDGE_NOTE_BODY_LENGTH,
  MAX_KNOWLEDGE_NOTE_TAG_LENGTH,
  MAX_KNOWLEDGE_NOTE_TAGS,
  MAX_KNOWLEDGE_NOTE_TITLE_LENGTH,
  type KnowledgeNote,
} from './model.ts';
import { announceLocalDataChange } from '../../shared/local-data-events.ts';
import { getLearningStorage } from '../../shared/scoped-storage.ts';

export const KNOWLEDGE_NOTE_STORAGE_KEY = 'canarylearning.knowledge-space.notes.v1';
type KnowledgeReader = Pick<Storage, 'getItem'>;
type KnowledgeWriter = Pick<Storage, 'setItem'>;

export interface KnowledgeLoadResult {
  notes: KnowledgeNote[];
  warning: string | null;
}

export function isKnowledgeNote(value: unknown): value is KnowledgeNote {
  if (typeof value !== 'object' || value === null) return false;
  const note = value as Record<string, unknown>;
  if (
    typeof note.id !== 'string' ||
    note.id.trim().length === 0 ||
    typeof note.title !== 'string' ||
    note.title.trim().length === 0 ||
    note.title.length > MAX_KNOWLEDGE_NOTE_TITLE_LENGTH ||
    typeof note.body !== 'string' ||
    note.body.trim().length === 0 ||
    note.body.length > MAX_KNOWLEDGE_NOTE_BODY_LENGTH ||
    !Array.isArray(note.tags) ||
    note.tags.length > MAX_KNOWLEDGE_NOTE_TAGS ||
    !note.tags.every(
      (tag) =>
        typeof tag === 'string' &&
        tag.trim().length > 0 &&
        tag === tag.trim() &&
        tag.length <= MAX_KNOWLEDGE_NOTE_TAG_LENGTH,
    ) ||
    typeof note.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(note.createdAt)) ||
    typeof note.updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(note.updatedAt))
  ) {
    return false;
  }
  const normalizedTags = (note.tags as string[]).map((tag) => tag.toLocaleLowerCase());
  return new Set(normalizedTags).size === normalizedTags.length;
}

export function loadKnowledgeNotes(storage?: KnowledgeReader): KnowledgeLoadResult {
  try {
    const browserStorage = storage ?? getLearningStorage();
    const storedValue = browserStorage.getItem(KNOWLEDGE_NOTE_STORAGE_KEY);
    if (storedValue === null) return { notes: [], warning: null };

    const parsed: unknown = JSON.parse(storedValue);
    if (!Array.isArray(parsed)) {
      return { notes: [], warning: '本地笔记数据格式无法识别；当前列表暂为空。' };
    }

    const notes: KnowledgeNote[] = [];
    const ids = new Set<string>();
    let hasInvalidNote = false;
    for (const value of parsed) {
      if (!isKnowledgeNote(value) || ids.has(value.id)) {
        hasInvalidNote = true;
        continue;
      }
      ids.add(value.id);
      notes.push(value);
    }
    if (hasInvalidNote) {
      return { notes, warning: '部分本地笔记数据无法识别，仅显示可读取的笔记。' };
    }
    return { notes, warning: null };
  } catch {
    return {
      notes: [],
      warning: '无法读取此浏览器中的笔记数据；请检查浏览器存储设置后刷新重试。',
    };
  }
}

export function saveKnowledgeNotes(notes: KnowledgeNote[], storage?: KnowledgeWriter): void {
  const browserStorage = storage ?? getLearningStorage();
  browserStorage.setItem(KNOWLEDGE_NOTE_STORAGE_KEY, JSON.stringify(notes));
  if (storage === undefined) announceLocalDataChange();
}
