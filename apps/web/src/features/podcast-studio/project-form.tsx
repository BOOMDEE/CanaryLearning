import { useState, type FormEvent } from 'react';
import { MAX_PODCAST_PROJECT_TITLE_LENGTH, type PodcastProject } from './model.ts';

interface PodcastProjectFormProps {
  project: PodcastProject | null;
  onSave: (title: string) => boolean;
  onCancel: () => void;
}

export function PodcastProjectForm({ project, onSave, onCancel }: PodcastProjectFormProps) {
  const [title, setTitle] = useState(project?.title ?? '');
  const [error, setError] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setError('请填写项目名称。');
      return;
    }
    if (cleanedTitle.length > MAX_PODCAST_PROJECT_TITLE_LENGTH) {
      setError(`项目名称不能超过 ${MAX_PODCAST_PROJECT_TITLE_LENGTH} 个字符。`);
      return;
    }
    if (onSave(cleanedTitle)) setError('');
  }

  return (
    <section className="podcast-project-form-panel" aria-labelledby="podcast-project-form-title">
      <div className="podcast-form-heading">
        <span className="composer-kicker">手动编写 · 本地保存</span>
        <h3 id="podcast-project-form-title">{project ? '编辑播客项目' : '新建播客项目'}</h3>
        <p>先为脚本取一个名称，之后可添加并整理文本段落。</p>
      </div>
      <form className="podcast-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="podcast-project-title">项目名称</label>
        <input
          id="podcast-project-title"
          name="podcast-project-title"
          type="text"
          value={title}
          maxLength={MAX_PODCAST_PROJECT_TITLE_LENGTH}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError('');
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'podcast-project-title-hint podcast-project-form-error' : 'podcast-project-title-hint'}
          autoComplete="off"
          autoFocus
        />
        <p id="podcast-project-title-hint" className="podcast-field-hint">
          必填，最多 {MAX_PODCAST_PROJECT_TITLE_LENGTH} 个字符
        </p>
        {error && <p id="podcast-project-form-error" className="podcast-field-error" role="alert">{error}</p>}
        <div className="podcast-form-actions">
          <button className="button button-primary" type="submit">{project ? '保存项目' : '创建项目'}</button>
          <button className="button button-secondary" type="button" onClick={onCancel}>取消</button>
        </div>
      </form>
    </section>
  );
}
