export const MAX_KNOWLEDGE_NOTE_TITLE_LENGTH = 120;
export const MAX_KNOWLEDGE_NOTE_BODY_LENGTH = 12_000;
export const MAX_KNOWLEDGE_NOTE_TAGS = 12;
export const MAX_KNOWLEDGE_NOTE_TAG_LENGTH = 32;

export interface KnowledgeNoteFields {
  title: string;
  body: string;
  tags: string[];
}

export interface KnowledgeNote extends KnowledgeNoteFields {
  id: string;
  createdAt: string;
  updatedAt: string;
}

function createKnowledgeNoteId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `knowledge-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeKnowledgeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const value of tags) {
    const tag = value.trim();
    const key = tag.toLocaleLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    normalized.push(tag);
  }
  return normalized;
}

export function createKnowledgeNote(fields: KnowledgeNoteFields): KnowledgeNote {
  const now = new Date().toISOString();
  return {
    id: createKnowledgeNoteId(),
    title: fields.title.trim(),
    body: fields.body.trim(),
    tags: normalizeKnowledgeTags(fields.tags),
    createdAt: now,
    updatedAt: now,
  };
}

export function updateKnowledgeNote(
  notes: KnowledgeNote[],
  noteId: string,
  fields: KnowledgeNoteFields,
): KnowledgeNote[] {
  return notes.map((note) =>
    note.id === noteId
      ? {
          ...note,
          title: fields.title.trim(),
          body: fields.body.trim(),
          tags: normalizeKnowledgeTags(fields.tags),
          updatedAt: new Date().toISOString(),
        }
      : note,
  );
}

export function deleteKnowledgeNote(notes: KnowledgeNote[], noteId: string): KnowledgeNote[] {
  return notes.filter((note) => note.id !== noteId);
}

export function filterKnowledgeNotes(
  notes: KnowledgeNote[],
  query: string,
  selectedTag: string,
): KnowledgeNote[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const normalizedTag = selectedTag.toLocaleLowerCase();
  return notes.filter((note) => {
    const matchesQuery =
      normalizedQuery.length === 0 ||
      [note.title, note.body, ...note.tags].some((value) =>
        value.toLocaleLowerCase().includes(normalizedQuery),
      );
    const matchesTag =
      normalizedTag.length === 0 ||
      note.tags.some((tag) => tag.toLocaleLowerCase() === normalizedTag);
    return matchesQuery && matchesTag;
  });
}
