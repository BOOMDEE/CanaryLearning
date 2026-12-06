export type RecordAnchorKind = 'task' | 'recall' | 'mistake';

export function recordAnchorId(kind: RecordAnchorKind, id: string): string {
  const encodedId = Array.from(id, (character) => character.codePointAt(0)?.toString(16) ?? '0').join('-');
  return `${kind}-${encodedId}`;
}
