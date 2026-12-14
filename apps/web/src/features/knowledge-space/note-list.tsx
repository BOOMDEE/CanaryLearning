import type { KnowledgeNote } from './model';

interface KnowledgeNoteListProps {
  notes: KnowledgeNote[];
  pendingDeleteId: string | null;
  onEdit: (note: KnowledgeNote) => void;
  onRequestDelete: (noteId: string) => void;
  onConfirmDelete: (noteId: string) => void;
  onCancelDelete: () => void;
}

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).format(date);
}

export function KnowledgeNoteList({
  notes,
  pendingDeleteId,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: KnowledgeNoteListProps) {
  return (
    <ul className="knowledge-note-list">
      {notes.map((note) => {
        const isPendingDelete = pendingDeleteId === note.id;
        return (
          <li className="knowledge-note-row" key={note.id}>
            <article className="knowledge-note">
              <div className="knowledge-note-heading">
                <div className="knowledge-note-copy">
                  <p className="knowledge-note-updated">更新于 {formatUpdatedAt(note.updatedAt)}</p>
                  <h4>{note.title}</h4>
                </div>
                <div className="knowledge-note-actions">
                  <button
                    className="button button-tertiary"
                    type="button"
                    onClick={() => onEdit(note)}
                    aria-label={`编辑笔记：${note.title}`}
                  >
                    编辑
                  </button>
                  {isPendingDelete ? (
                    <>
                      <button
                        className="button button-danger"
                        type="button"
                        onClick={() => onConfirmDelete(note.id)}
                        aria-label={`确认删除笔记：${note.title}`}
                      >
                        确认删除
                      </button>
                      <button className="button button-tertiary" type="button" onClick={onCancelDelete}>
                        取消
                      </button>
                    </>
                  ) : (
                    <button
                      className="button button-tertiary"
                      type="button"
                      onClick={() => onRequestDelete(note.id)}
                      aria-label={`删除笔记：${note.title}`}
                    >
                      删除
                    </button>
                  )}
                </div>
              </div>
              <p className="knowledge-note-body">{note.body}</p>
              {note.tags.length > 0 && (
                <ul className="knowledge-note-tags" aria-label={`${note.title}的标签`}>
                  {note.tags.map((tag) => (
                    <li key={tag}>{tag}</li>
                  ))}
                </ul>
              )}
            </article>
          </li>
        );
      })}
    </ul>
  );
}
