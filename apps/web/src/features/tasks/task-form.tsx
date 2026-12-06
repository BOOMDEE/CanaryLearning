import { useState, type FormEvent } from 'react';

const MAX_TITLE_LENGTH = 120;

interface TaskFormProps {
  onCreate: (title: string) => boolean;
}

export function TaskForm({ onCreate }: TaskFormProps) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedTitle = title.trim();

    if (!cleanedTitle) {
      setError('请先写下一项学习任务。');
      return;
    }

    if (cleanedTitle.length > MAX_TITLE_LENGTH) {
      setError(`任务名称不能超过 ${MAX_TITLE_LENGTH} 个字符。`);
      return;
    }

    if (onCreate(cleanedTitle)) {
      setTitle('');
      setError('');
    }
  }

  return (
    <section className="composer" aria-labelledby="composer-title">
      <div className="composer-heading">
        <span className="composer-kicker">从一件小事开始</span>
        <h2 id="composer-title">记下要学的内容</h2>
        <p>写得具体一点，下一步就会更清楚。</p>
      </div>

      <form className="task-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="task-title">任务名称</label>
        <input
          id="task-title"
          name="task-title"
          type="text"
          value={title}
          maxLength={MAX_TITLE_LENGTH}
          onChange={(event) => {
            setTitle(event.target.value);
            if (error) setError('');
          }}
          placeholder="写下一件想学会的事"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'task-title-hint task-title-error' : 'task-title-hint'}
          autoComplete="off"
        />
        <p id="task-title-hint" className="field-hint">
          最多 {MAX_TITLE_LENGTH} 个字符
        </p>
        {error && (
          <p id="task-title-error" className="field-error" role="alert">
            {error}
          </p>
        )}
        <button className="button button-primary" type="submit">
          <span className="button-plus" aria-hidden="true">+</span>
          添加任务
        </button>
      </form>
    </section>
  );
}
