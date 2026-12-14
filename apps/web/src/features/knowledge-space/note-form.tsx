import { useState, type FormEvent } from 'react';
import {
  MAX_KNOWLEDGE_NOTE_BODY_LENGTH,
  MAX_KNOWLEDGE_NOTE_TAG_LENGTH,
  MAX_KNOWLEDGE_NOTE_TAGS,
  MAX_KNOWLEDGE_NOTE_TITLE_LENGTH,
  normalizeKnowledgeTags,
  type KnowledgeNote,
  type KnowledgeNoteFields,
} from './model';

interface KnowledgeNoteFormProps {
  editingNote: KnowledgeNote | null;
  onSave: (fields: KnowledgeNoteFields) => boolean;
  onCancel: () => void;
}

type FormError = {
  field: 'title' | 'body' | 'tags';
  message: string;
};

function parseTags(value: string): { tags: string[]; error: string | null } {
  const tags = normalizeKnowledgeTags(value.split(/[，,、\n]/u));
  if (tags.length > MAX_KNOWLEDGE_NOTE_TAGS) {
    return { tags, error: `最多添加 ${MAX_KNOWLEDGE_NOTE_TAGS} 个标签。` };
  }
  if (tags.some((tag) => tag.length > MAX_KNOWLEDGE_NOTE_TAG_LENGTH)) {
    return { tags, error: `每个标签不能超过 ${MAX_KNOWLEDGE_NOTE_TAG_LENGTH} 个字符。` };
  }
  return { tags, error: null };
}

export function KnowledgeNoteForm({ editingNote, onSave, onCancel }: KnowledgeNoteFormProps) {
  const [title, setTitle] = useState(editingNote?.title ?? '');
  const [body, setBody] = useState(editingNote?.body ?? '');
  const [tagText, setTagText] = useState(editingNote?.tags.join('、') ?? '');
  const [error, setError] = useState<FormError | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedTitle = title.trim();
    const cleanedBody = body.trim();
    const parsedTags = parseTags(tagText);
    if (!cleanedTitle) {
      setError({ field: 'title', message: '请填写笔记标题。' });
      return;
    }
    if (cleanedTitle.length > MAX_KNOWLEDGE_NOTE_TITLE_LENGTH) {
      setError({ field: 'title', message: `标题不能超过 ${MAX_KNOWLEDGE_NOTE_TITLE_LENGTH} 个字符。` });
      return;
    }
    if (!cleanedBody) {
      setError({ field: 'body', message: '请填写笔记正文。' });
      return;
    }
    if (cleanedBody.length > MAX_KNOWLEDGE_NOTE_BODY_LENGTH) {
      setError({ field: 'body', message: `正文不能超过 ${MAX_KNOWLEDGE_NOTE_BODY_LENGTH} 个字符。` });
      return;
    }
    if (parsedTags.error) {
      setError({ field: 'tags', message: parsedTags.error });
      return;
    }
    if (onSave({ title: cleanedTitle, body: cleanedBody, tags: parsedTags.tags })) {
      setTitle('');
      setBody('');
      setTagText('');
      setError(null);
    }
  }

  return (
    <section className="knowledge-form-panel" aria-labelledby="knowledge-form-title">
      <div className="knowledge-form-heading">
        <span className="composer-kicker">手动整理 · 随时修改</span>
        <h3 id="knowledge-form-title">{editingNote ? '编辑笔记' : '新建笔记'}</h3>
        <p>记下你想留住的内容，再用标签方便查找。</p>
      </div>
      <form className="knowledge-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="knowledge-note-title">标题</label>
        <input
          id="knowledge-note-title"
          name="knowledge-note-title"
          type="text"
          value={title}
          maxLength={MAX_KNOWLEDGE_NOTE_TITLE_LENGTH}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error?.field === 'title') setError(null);
          }}
          aria-invalid={error?.field === 'title'}
          aria-describedby={error?.field === 'title' ? 'knowledge-title-hint knowledge-form-error' : 'knowledge-title-hint'}
          autoComplete="off"
        />
        <p id="knowledge-title-hint" className="field-hint">
          必填，最多 {MAX_KNOWLEDGE_NOTE_TITLE_LENGTH} 个字符
        </p>

        <label htmlFor="knowledge-note-body">正文</label>
        <textarea
          id="knowledge-note-body"
          name="knowledge-note-body"
          rows={8}
          value={body}
          maxLength={MAX_KNOWLEDGE_NOTE_BODY_LENGTH}
          onChange={(event) => {
            setBody(event.target.value);
            if (error?.field === 'body') setError(null);
          }}
          aria-invalid={error?.field === 'body'}
          aria-describedby={error?.field === 'body' ? 'knowledge-body-hint knowledge-form-error' : 'knowledge-body-hint'}
        />
        <p id="knowledge-body-hint" className="field-hint">
          必填，最多 {MAX_KNOWLEDGE_NOTE_BODY_LENGTH} 个字符；支持换行
        </p>

        <label htmlFor="knowledge-note-tags">标签（选填）</label>
        <input
          id="knowledge-note-tags"
          name="knowledge-note-tags"
          type="text"
          value={tagText}
          onChange={(event) => {
            setTagText(event.target.value);
            if (error?.field === 'tags') setError(null);
          }}
          placeholder="例如：数学、复习"
          aria-invalid={error?.field === 'tags'}
          aria-describedby={error?.field === 'tags' ? 'knowledge-tags-hint knowledge-form-error' : 'knowledge-tags-hint'}
          autoComplete="off"
        />
        <p id="knowledge-tags-hint" className="field-hint">
          用逗号、顿号或换行分隔；最多 {MAX_KNOWLEDGE_NOTE_TAGS} 个标签，每个不超过 {MAX_KNOWLEDGE_NOTE_TAG_LENGTH} 个字符
        </p>

        {error && (
          <p id="knowledge-form-error" className="field-error" role="alert">
            {error.message}
          </p>
        )}
        <div className="knowledge-form-actions">
          <button className="button button-primary" type="submit">
            {editingNote ? '保存修改' : '保存笔记'}
          </button>
          {editingNote && (
            <button className="button button-secondary" type="button" onClick={onCancel}>
              取消编辑
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
