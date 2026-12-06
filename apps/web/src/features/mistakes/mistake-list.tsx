import {
  MISTAKE_REASON_LABELS,
  type MistakeEntry,
  type MistakeStatus,
} from './model';
import { recordAnchorId } from '../../shared/record-anchor-id';

interface MistakeListProps {
  entries: MistakeEntry[];
  pendingDeleteId: string | null;
  onSetStatus: (entryId: string, status: MistakeStatus) => void;
  onEdit: (entry: MistakeEntry) => void;
  onRequestDelete: (entryId: string) => void;
  onConfirmDelete: (entryId: string) => void;
  onCancelDelete: () => void;
}

export function MistakeList({
  entries,
  pendingDeleteId,
  onSetStatus,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: MistakeListProps) {
  const needsReviewCount = entries.filter((entry) => entry.status === 'needs-review').length;
  const reviewedCount = entries.length - needsReviewCount;

  return (
    <section className="mistake-library" aria-labelledby="mistake-library-title">
      <div className="mistake-library-heading">
        <div>
          <span className="section-kicker">你的记录</span>
          <h3 id="mistake-library-title">错题列表</h3>
        </div>
        <p className="mistake-count" aria-live="polite">
          {needsReviewCount} 条待复习 · {reviewedCount} 条已复习
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="mistake-empty-state">
          <h4>这里还没有错题</h4>
          <p>列表为空。可以从旁边的表单手动记下第一道，或稍后再来。</p>
        </div>
      ) : (
        <ul className="mistake-entry-list">
          {entries.map((entry) => {
            const isReviewed = entry.status === 'reviewed';
            const isPendingDelete = pendingDeleteId === entry.id;

            return (
              <li
                id={recordAnchorId('mistake', entry.id)}
                className="mistake-entry-row"
                key={entry.id}
                tabIndex={-1}
              >
                <article className="mistake-entry">
                  <div className="mistake-entry-heading">
                    <div className="mistake-entry-copy">
                      <p className={`mistake-status${isReviewed ? ' is-reviewed' : ''}`}>
                        {isReviewed ? '已复习' : '待复习'}
                      </p>
                      <h4>{entry.question}</h4>
                      <p className="mistake-knowledge-point">
                        <span>知识点</span>
                        {entry.knowledgePoint}
                      </p>
                    </div>

                    <div className="mistake-entry-actions">
                      <button
                        className="button button-secondary"
                        type="button"
                        onClick={() => onSetStatus(entry.id, isReviewed ? 'needs-review' : 'reviewed')}
                        aria-label={`${isReviewed ? '标记为待复习' : '标记为已复习'}：${entry.question}`}
                      >
                        {isReviewed ? '标记待复习' : '标记已复习'}
                      </button>
                      <button
                        className="button button-tertiary"
                        type="button"
                        onClick={() => onEdit(entry)}
                        aria-label={`编辑错题：${entry.question}`}
                      >
                        编辑
                      </button>
                      {isPendingDelete ? (
                        <>
                          <button
                            className="button button-danger"
                            type="button"
                            onClick={() => onConfirmDelete(entry.id)}
                            aria-label={`确认删除错题：${entry.question}`}
                          >
                            确认删除
                          </button>
                          <button
                            className="button button-tertiary"
                            type="button"
                            onClick={onCancelDelete}
                          >
                            取消
                          </button>
                        </>
                      ) : (
                        <button
                          className="button button-tertiary"
                          type="button"
                          onClick={() => onRequestDelete(entry.id)}
                          aria-label={`删除错题：${entry.question}`}
                        >
                          删除
                        </button>
                      )}
                    </div>
                  </div>

                  <details className="mistake-entry-details">
                    <summary>查看完整记录</summary>
                    <dl>
                      <div>
                        <dt>自己的错误答案</dt>
                        <dd>{entry.ownAnswer}</dd>
                      </div>
                      <div>
                        <dt>正确答案</dt>
                        <dd>{entry.correctAnswer}</dd>
                      </div>
                      <div>
                        <dt>我记录的错误原因</dt>
                        <dd>{entry.reason ? MISTAKE_REASON_LABELS[entry.reason] : '未填写'}</dd>
                      </div>
                    </dl>
                  </details>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
