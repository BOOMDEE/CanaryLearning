import { useState, type FormEvent } from 'react';
import {
  MAX_PODCAST_SEGMENT_BODY_LENGTH,
  MAX_PODCAST_SEGMENT_TITLE_LENGTH,
  type PodcastSegment,
  type PodcastSegmentFields,
} from './model.ts';

interface PodcastSegmentFormProps {
  segment: PodcastSegment | null;
  onSave: (fields: PodcastSegmentFields) => boolean;
  onCancel: () => void;
}

type SegmentFormError = { field: 'title' | 'body'; message: string };

export function PodcastSegmentForm({ segment, onSave, onCancel }: PodcastSegmentFormProps) {
  const [title, setTitle] = useState(segment?.title ?? '');
  const [body, setBody] = useState(segment?.body ?? '');
  const [error, setError] = useState<SegmentFormError | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedTitle = title.trim();
    const cleanedBody = body.trim();
    if (!cleanedTitle) {
      setError({ field: 'title', message: '请填写段落标题。' });
      return;
    }
    if (cleanedTitle.length > MAX_PODCAST_SEGMENT_TITLE_LENGTH) {
      setError({ field: 'title', message: `段落标题不能超过 ${MAX_PODCAST_SEGMENT_TITLE_LENGTH} 个字符。` });
      return;
    }
    if (!cleanedBody) {
      setError({ field: 'body', message: '请填写段落正文。' });
      return;
    }
    if (cleanedBody.length > MAX_PODCAST_SEGMENT_BODY_LENGTH) {
      setError({ field: 'body', message: `段落正文不能超过 ${MAX_PODCAST_SEGMENT_BODY_LENGTH} 个字符。` });
      return;
    }
    if (onSave({ title: cleanedTitle, body: cleanedBody })) setError(null);
  }

  return (
    <form className="podcast-form podcast-segment-form" onSubmit={handleSubmit} noValidate>
      <h4>{segment ? '编辑文本段落' : '添加文本段落'}</h4>
      <label htmlFor={`podcast-segment-title-${segment?.id ?? 'new'}`}>段落标题</label>
      <input
        id={`podcast-segment-title-${segment?.id ?? 'new'}`}
        name="podcast-segment-title"
        type="text"
        value={title}
        maxLength={MAX_PODCAST_SEGMENT_TITLE_LENGTH}
        onChange={(event) => {
          setTitle(event.target.value);
          if (error?.field === 'title') setError(null);
        }}
        aria-invalid={error?.field === 'title'}
        aria-describedby={error?.field === 'title' ? 'podcast-segment-title-hint podcast-segment-form-error' : 'podcast-segment-title-hint'}
        autoComplete="off"
        autoFocus
      />
      <p id="podcast-segment-title-hint" className="podcast-field-hint">
        必填，最多 {MAX_PODCAST_SEGMENT_TITLE_LENGTH} 个字符
      </p>
      <label htmlFor={`podcast-segment-body-${segment?.id ?? 'new'}`}>段落正文</label>
      <textarea
        id={`podcast-segment-body-${segment?.id ?? 'new'}`}
        name="podcast-segment-body"
        rows={7}
        value={body}
        maxLength={MAX_PODCAST_SEGMENT_BODY_LENGTH}
        onChange={(event) => {
          setBody(event.target.value);
          if (error?.field === 'body') setError(null);
        }}
        aria-invalid={error?.field === 'body'}
        aria-describedby={error?.field === 'body' ? 'podcast-segment-body-hint podcast-segment-form-error' : 'podcast-segment-body-hint'}
      />
      <p id="podcast-segment-body-hint" className="podcast-field-hint">
        必填，最多 {MAX_PODCAST_SEGMENT_BODY_LENGTH} 个字符；支持换行
      </p>
      {error && <p id="podcast-segment-form-error" className="podcast-field-error" role="alert">{error.message}</p>}
      <div className="podcast-form-actions">
        <button className="button button-primary" type="submit">{segment ? '保存段落' : '添加段落'}</button>
        <button className="button button-secondary" type="button" onClick={onCancel}>取消</button>
      </div>
    </form>
  );
}
