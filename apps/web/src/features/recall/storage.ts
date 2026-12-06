import {
  MAX_RECALL_ANSWER_LENGTH,
  MAX_RECALL_QUESTION_LENGTH,
  type RecallCard,
} from './model.ts';
import { announceLocalDataChange } from '../../shared/local-data-events.ts';
import { getLearningStorage } from '../../shared/scoped-storage.ts';

export const RECALL_STORAGE_KEY = 'canarylearning.recall-studio.cards.v1';
type RecallReader = Pick<Storage, 'getItem'>;
type RecallWriter = Pick<Storage, 'setItem'>;

export interface RecallLoadResult {
  cards: RecallCard[];
  warning: string | null;
}

export function isRecallCard(value: unknown): value is RecallCard {
  if (typeof value !== 'object' || value === null) return false;

  const card = value as Record<string, unknown>;
  return (
    typeof card.id === 'string' &&
    card.id.trim().length > 0 &&
    typeof card.question === 'string' &&
    card.question.trim().length > 0 &&
    card.question.length <= MAX_RECALL_QUESTION_LENGTH &&
    typeof card.answer === 'string' &&
    card.answer.trim().length > 0 &&
    card.answer.length <= MAX_RECALL_ANSWER_LENGTH &&
    (card.status === 'again' || card.status === 'mastered') &&
    typeof card.createdAt === 'string' &&
    Number.isFinite(Date.parse(card.createdAt))
  );
}

export function loadRecallCards(storage?: RecallReader): RecallLoadResult {
  try {
    const browserStorage = storage ?? getLearningStorage();
    const storedValue = browserStorage.getItem(RECALL_STORAGE_KEY);

    if (storedValue === null) {
      return { cards: [], warning: null };
    }

    const parsed: unknown = JSON.parse(storedValue);
    if (!Array.isArray(parsed)) {
      return { cards: [], warning: '本地问答卡数据格式无法识别；当前列表暂为空。' };
    }

    const cards: RecallCard[] = [];
    const ids = new Set<string>();
    let hasInvalidCard = false;

    for (const value of parsed) {
      if (!isRecallCard(value) || ids.has(value.id)) {
        hasInvalidCard = true;
        continue;
      }
      ids.add(value.id);
      cards.push(value);
    }

    if (hasInvalidCard) {
      return {
        cards,
        warning: '部分本地问答卡数据无法识别，仅显示可读取的卡片。',
      };
    }

    return { cards, warning: null };
  } catch {
    return {
      cards: [],
      warning: '无法读取此浏览器中的问答卡；请检查浏览器存储设置后刷新重试。',
    };
  }
}

export function saveRecallCards(cards: RecallCard[], storage?: RecallWriter): void {
  const browserStorage = storage ?? getLearningStorage();
  browserStorage.setItem(RECALL_STORAGE_KEY, JSON.stringify(cards));
  if (storage === undefined) announceLocalDataChange();
}
