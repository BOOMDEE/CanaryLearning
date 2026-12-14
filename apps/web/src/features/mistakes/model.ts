export const MAX_MISTAKE_QUESTION_LENGTH = 1200;
export const MAX_MISTAKE_ANSWER_LENGTH = 2400;
export const MAX_MISTAKE_KNOWLEDGE_LENGTH = 160;

export type MistakeReason =
  | 'concept-gap'
  | 'careless'
  | 'calculation'
  | 'memory-gap'
  | 'misread'
  | 'other';

export const MISTAKE_REASON_LABELS: Record<MistakeReason, string> = {
  'concept-gap': '概念没理解',
  careless: '粗心或漏看条件',
  calculation: '计算失误',
  'memory-gap': '记忆不牢',
  misread: '审题偏差',
  other: '其他',
};

export type MistakeStatus = 'needs-review' | 'reviewed';

export interface MistakeFields {
  question: string;
  ownAnswer: string;
  correctAnswer: string;
  knowledgePoint: string;
  reason: MistakeReason | null;
}

export interface MistakeEntry extends MistakeFields {
  id: string;
  status: MistakeStatus;
  createdAt: string;
}

function createMistakeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `mistake-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createMistakeEntry(fields: MistakeFields): MistakeEntry {
  return {
    id: createMistakeId(),
    ...fields,
    status: 'needs-review',
    createdAt: new Date().toISOString(),
  };
}

export function updateMistakeEntry(
  entries: MistakeEntry[],
  entryId: string,
  fields: MistakeFields,
): MistakeEntry[] {
  return entries.map((entry) =>
    entry.id === entryId ? { ...entry, ...fields } : entry,
  );
}

export function setMistakeStatus(
  entries: MistakeEntry[],
  entryId: string,
  status: MistakeStatus,
): MistakeEntry[] {
  return entries.map((entry) => (entry.id === entryId ? { ...entry, status } : entry));
}

export function deleteMistakeEntry(entries: MistakeEntry[], entryId: string): MistakeEntry[] {
  return entries.filter((entry) => entry.id !== entryId);
}
