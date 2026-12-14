import type { PodcastSegment } from './model.ts';
import { PodcastSegmentForm } from './segment-form';

interface PodcastSegmentListProps {
  segments: PodcastSegment[];
  editingSegmentId: string | null;
  pendingDeleteId: string | null;
  onEdit: (segment: PodcastSegment) => void;
  onSaveEdit: (segmentId: string, title: string, body: string) => boolean;
  onCancelEdit: () => void;
  onMove: (segmentId: string, direction: 'up' | 'down') => void;
  onRequestDelete: (segmentId: string) => void;
  onConfirmDelete: (segmentId: string) => void;
  onCancelDelete: () => void;
}

export function PodcastSegmentList({
  segments,
  editingSegmentId,
  pendingDeleteId,
  onEdit,
  onSaveEdit,
  onCancelEdit,
  onMove,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: PodcastSegmentListProps) {
  return (
    <ol className="podcast-segment-list">
      {segments.map((segment, index) => {
        const isEditing = editingSegmentId === segment.id;
        const isPendingDelete = pendingDeleteId === segment.id;
        return (
          <li className="podcast-segment-item" key={segment.id}>
            {isEditing ? (
              <PodcastSegmentForm
                key={segment.id}
                segment={segment}
                onSave={(fields) => onSaveEdit(segment.id, fields.title, fields.body)}
                onCancel={onCancelEdit}
              />
            ) : (
              <article className="podcast-segment-entry">
                <div className="podcast-segment-heading">
                  <div className="podcast-segment-copy">
                    <p className="podcast-segment-position">第 {index + 1} 段</p>
                    <h4>{segment.title}</h4>
                  </div>
                  <div className="podcast-segment-actions" aria-label={`${segment.title}的段落操作`}>
                    <button
                      className="button button-tertiary"
                      type="button"
                      disabled={index === 0}
                      aria-label={`将段落“${segment.title}”上移`}
                      onClick={() => onMove(segment.id, 'up')}
                    >
                      上移
                    </button>
                    <button
                      className="button button-tertiary"
                      type="button"
                      disabled={index === segments.length - 1}
                      aria-label={`将段落“${segment.title}”下移`}
                      onClick={() => onMove(segment.id, 'down')}
                    >
                      下移
                    </button>
                    <button
                      className="button button-tertiary"
                      type="button"
                      onClick={() => onEdit(segment)}
                      aria-label={`编辑段落：${segment.title}`}
                    >
                      编辑
                    </button>
                    {isPendingDelete ? (
                      <>
                        <button
                          className="button button-danger"
                          type="button"
                          onClick={() => onConfirmDelete(segment.id)}
                          aria-label={`确认删除段落：${segment.title}`}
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
                        onClick={() => onRequestDelete(segment.id)}
                        aria-label={`删除段落：${segment.title}`}
                      >
                        删除
                      </button>
                    )}
                  </div>
                </div>
                <p className="podcast-segment-body">{segment.body}</p>
              </article>
            )}
          </li>
        );
      })}
    </ol>
  );
}
