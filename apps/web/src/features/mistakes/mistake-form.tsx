import { useState, type FormEvent } from 'react';
import {
  MAX_MISTAKE_ANSWER_LENGTH,
  MAX_MISTAKE_KNOWLEDGE_LENGTH,
  MAX_MISTAKE_QUESTION_LENGTH,
  MISTAKE_REASON_LABELS,
  type MistakeEntry,
  type MistakeFields,
  type MistakeReason,
} from './model';

interface MistakeFormProps {
  editingEntry: MistakeEntry | null;
  onSave: (fields: MistakeFields) => boolean;
  onCancel: () => void;
}

type MistakeFormError = {
  field: keyof MistakeFields;
  message: string;
};

const reasonOptions = Object.entries(MISTAKE_REASON_LABELS) as [MistakeReason, string][];

export function MistakeForm({ editingEntry, onSave, onCancel }: MistakeFormProps) {
  const [question, setQuestion] = useState(editingEntry?.question ?? '');
  const [ownAnswer, setOwnAnswer] = useState(editingEntry?.ownAnswer ?? '');
  const [correctAnswer, setCorrectAnswer] = useState(editingEntry?.correctAnswer ?? '');
  const [knowledgePoint, setKnowledgePoint] = useState(editingEntry?.knowledgePoint ?? '');
  const [reason, setReason] = useState<MistakeReason | null>(editingEntry?.reason ?? null);
  const [error, setError] = useState<MistakeFormError | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const fields: MistakeFields = {
      question: question.trim(),
      ownAnswer: ownAnswer.trim(),
      correctAnswer: correctAnswer.trim(),
      knowledgePoint: knowledgePoint.trim(),
      reason,
    };
    const requiredFields: Array<{
      field: keyof MistakeFields;
      value: string;
      label: string;
      maxLength: number;
    }> = [
      { field: 'question', value: fields.question, label: '题目', maxLength: MAX_MISTAKE_QUESTION_LENGTH },
      { field: 'ownAnswer', value: fields.ownAnswer, label: '自己的错误答案', maxLength: MAX_MISTAKE_ANSWER_LENGTH },
      { field: 'correctAnswer', value: fields.correctAnswer, label: '正确答案', maxLength: MAX_MISTAKE_ANSWER_LENGTH },
      { field: 'knowledgePoint', value: fields.knowledgePoint, label: '知识点', maxLength: MAX_MISTAKE_KNOWLEDGE_LENGTH },
    ];

    for (const item of requiredFields) {
      if (!item.value) {
        setError({ field: item.field, message: `请填写${item.label}。` });
        return;
      }
      if (item.value.length > item.maxLength) {
        setError({ field: item.field, message: `${item.label}不能超过 ${item.maxLength} 个字符。` });
        return;
      }
    }

    if (onSave(fields)) {
      setQuestion('');
      setOwnAnswer('');
      setCorrectAnswer('');
      setKnowledgePoint('');
      setReason(null);
      setError(null);
    }
  }

  function describedBy(field: keyof MistakeFields, hintId: string) {
    return error?.field === field ? `${hintId} mistake-form-error` : hintId;
  }

  return (
    <section className="mistake-form-panel" aria-labelledby="mistake-form-title">
      <div className="mistake-form-heading">
        <span className="composer-kicker">自己记录 · 随时修改</span>
        <h3 id="mistake-form-title">{editingEntry ? '编辑错题' : '记下一道错题'}</h3>
        <p>写下当时的作答和你认可的正确答案，留给以后复盘。</p>
      </div>

      <form className="mistake-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="mistake-question">题目</label>
        <textarea
          id="mistake-question"
          name="mistake-question"
          rows={4}
          value={question}
          maxLength={MAX_MISTAKE_QUESTION_LENGTH}
          onChange={(event) => {
            setQuestion(event.target.value);
            if (error?.field === 'question') setError(null);
          }}
          aria-invalid={error?.field === 'question'}
          aria-describedby={describedBy('question', 'mistake-question-hint')}
        />
        <p id="mistake-question-hint" className="field-hint">
          必填，最多 {MAX_MISTAKE_QUESTION_LENGTH} 个字符
        </p>

        <label htmlFor="mistake-own-answer">自己的错误答案</label>
        <textarea
          id="mistake-own-answer"
          name="mistake-own-answer"
          rows={3}
          value={ownAnswer}
          maxLength={MAX_MISTAKE_ANSWER_LENGTH}
          onChange={(event) => {
            setOwnAnswer(event.target.value);
            if (error?.field === 'ownAnswer') setError(null);
          }}
          aria-invalid={error?.field === 'ownAnswer'}
          aria-describedby={describedBy('ownAnswer', 'mistake-own-answer-hint')}
        />
        <p id="mistake-own-answer-hint" className="field-hint">
          必填，最多 {MAX_MISTAKE_ANSWER_LENGTH} 个字符
        </p>

        <label htmlFor="mistake-correct-answer">正确答案</label>
        <textarea
          id="mistake-correct-answer"
          name="mistake-correct-answer"
          rows={3}
          value={correctAnswer}
          maxLength={MAX_MISTAKE_ANSWER_LENGTH}
          onChange={(event) => {
            setCorrectAnswer(event.target.value);
            if (error?.field === 'correctAnswer') setError(null);
          }}
          aria-invalid={error?.field === 'correctAnswer'}
          aria-describedby={describedBy('correctAnswer', 'mistake-correct-answer-hint')}
        />
        <p id="mistake-correct-answer-hint" className="field-hint">
          必填，最多 {MAX_MISTAKE_ANSWER_LENGTH} 个字符
        </p>

        <label htmlFor="mistake-knowledge-point">知识点</label>
        <input
          id="mistake-knowledge-point"
          name="mistake-knowledge-point"
          type="text"
          value={knowledgePoint}
          maxLength={MAX_MISTAKE_KNOWLEDGE_LENGTH}
          onChange={(event) => {
            setKnowledgePoint(event.target.value);
            if (error?.field === 'knowledgePoint') setError(null);
          }}
          aria-invalid={error?.field === 'knowledgePoint'}
          aria-describedby={describedBy('knowledgePoint', 'mistake-knowledge-point-hint')}
        />
        <p id="mistake-knowledge-point-hint" className="field-hint">
          必填，最多 {MAX_MISTAKE_KNOWLEDGE_LENGTH} 个字符
        </p>

        <label htmlFor="mistake-reason">我认为的错误原因（可选）</label>
        <select
          id="mistake-reason"
          name="mistake-reason"
          value={reason ?? ''}
          onChange={(event) => {
            const selectedReason = event.target.value;
            setReason(selectedReason === '' ? null : selectedReason as MistakeReason);
          }}
          aria-describedby="mistake-reason-hint"
        >
          <option value="">不填写原因</option>
          {reasonOptions.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <p id="mistake-reason-hint" className="field-hint">
          由你自己选择，不是系统诊断。
        </p>

        {error && (
          <p id="mistake-form-error" className="field-error" role="alert">
            {error.message}
          </p>
        )}

        <div className="mistake-form-actions">
          <button className="button button-primary" type="submit">
            {editingEntry ? '保存修改' : '添加错题'}
          </button>
          {editingEntry && (
            <button className="button button-secondary" type="button" onClick={onCancel}>
              取消编辑
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
