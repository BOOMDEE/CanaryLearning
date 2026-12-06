export const MAX_RECALL_QUESTION_LENGTH = 240;
export const MAX_RECALL_ANSWER_LENGTH = 2400;
export const MIN_RECALL_SOURCE_LENGTH = 80;
export const MAX_RECALL_SOURCE_LENGTH = 4000;

export type RecallStatus = 'again' | 'mastered';

export interface RecallCard {
  id: string;
  question: string;
  answer: string;
  status: RecallStatus;
  createdAt: string;
}

export interface RecallAiDraft {
  question: string;
  answer: string;
  evidence: string;
}

function createRecallCardId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `recall-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createRecallCard(question: string, answer: string): RecallCard {
  return {
    id: createRecallCardId(),
    question,
    answer,
    status: 'again',
    createdAt: new Date().toISOString(),
  };
}

export function updateRecallCard(
  cards: RecallCard[],
  cardId: string,
  question: string,
  answer: string,
): RecallCard[] {
  return cards.map((card) =>
    card.id === cardId ? { ...card, question, answer } : card,
  );
}

export function setRecallCardStatus(
  cards: RecallCard[],
  cardId: string,
  status: RecallStatus,
): RecallCard[] {
  return cards.map((card) => (card.id === cardId ? { ...card, status } : card));
}

export function deleteRecallCard(cards: RecallCard[], cardId: string): RecallCard[] {
  return cards.filter((card) => card.id !== cardId);
}
