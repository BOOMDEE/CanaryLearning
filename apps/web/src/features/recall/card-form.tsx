import { useState, type FormEvent } from 'react';
import {
  MAX_RECALL_ANSWER_LENGTH,
  MAX_RECALL_QUESTION_LENGTH,
  type RecallCard,
} from './model';

type RecallFormError = {
  field: 'question' | 'answer';
  message: string;
};

interface RecallCardFormProps {
  editingCard: RecallCard | null;
  onSave: (question: string, answer: string) => boolean;
  onCancel: () => void;
}

export function RecallCardForm({ editingCard, onSave, onCancel }: RecallCardFormProps) {
  const [question, setQuestion] = useState(editingCard?.question ?? '');
  const [answer, setAnswer] = useState(editingCard?.answer ?? '');
  const [error, setError] = useState<RecallFormError | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedQuestion = question.trim();
    const cleanedAnswer = answer.trim();

    if (!cleanedQuestion) {
      setError({ field: 'question', message: '请填写问题。' });
      return;
    }
    if (cleanedQuestion.length > MAX_RECALL_QUESTION_LENGTH) {
      setError({
        field: 'question',
        message: `问题不能超过 ${MAX_RECALL_QUESTION_LENGTH} 个字符。`,
      });
      return;
    }
    if (!cleanedAnswer) {
      setError({ field: 'answer', message: '请填写参考答案。' });
      return;
    }
    if (cleanedAnswer.length > MAX_RECALL_ANSWER_LENGTH) {
      setError({
        field: 'answer',
        message: `参考答案不能超过 ${MAX_RECALL_ANSWER_LENGTH} 个字符。`,
      });
      return;
    }

    if (onSave(cleanedQuestion, cleanedAnswer)) {
      setQuestion('');
      setAnswer('');
      setError(null);
    }
  }

  return (
    <section className="recall-composer" aria-labelledby="recall-form-title">
      <div className="recall-composer-heading">
        <span className="composer-kicker">自己编写 · 随时修改</span>
        <h3 id="recall-form-title">
          {editingCard ? '编辑问答卡' : '添加问答卡'}
        </h3>
        <p>写一个能靠回忆回答的问题，再补上你认可的参考答案。</p>
      </div>

      <form className="recall-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="recall-question">问题</label>
        <textarea
          id="recall-question"
          name="recall-question"
          rows={3}
          value={question}
          maxLength={MAX_RECALL_QUESTION_LENGTH}
          onChange={(event) => {
            setQuestion(event.target.value);
            if (error) setError(null);
          }}
          placeholder="写下你准备回忆的问题"
          aria-invalid={error?.field === 'question'}
          aria-describedby={
            error?.field === 'question'
              ? 'recall-question-hint recall-form-error'
              : 'recall-question-hint'
          }
        />
        <p id="recall-question-hint" className="field-hint">
          最多 {MAX_RECALL_QUESTION_LENGTH} 个字符
        </p>

        <label htmlFor="recall-answer">参考答案</label>
        <textarea
          id="recall-answer"
          name="recall-answer"
          rows={5}
          value={answer}
          maxLength={MAX_RECALL_ANSWER_LENGTH}
          onChange={(event) => {
            setAnswer(event.target.value);
            if (error) setError(null);
          }}
          placeholder="写下你认可的参考答案"
          aria-invalid={error?.field === 'answer'}
          aria-describedby={
            error?.field === 'answer'
              ? 'recall-answer-hint recall-form-error'
              : 'recall-answer-hint'
          }
        />
        <p id="recall-answer-hint" className="field-hint">
          最多 {MAX_RECALL_ANSWER_LENGTH} 个字符
        </p>

        {error && (
          <p id="recall-form-error" className="field-error" role="alert">
            {error.message}
          </p>
        )}

        <div className="recall-form-actions">
          <button className="button button-primary" type="submit">
            {editingCard ? '保存修改' : '添加卡片'}
          </button>
          {editingCard && (
            <button className="button button-secondary" type="button" onClick={onCancel}>
              取消编辑
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
