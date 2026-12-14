import { useEffect, useState, type ReactNode } from 'react';
import type { MistakeEntry } from '../mistakes/model';
import { loadMistakes, MISTAKE_STORAGE_KEY } from '../mistakes/storage';
import type { RecallCard } from '../recall/model';
import { loadRecallCards, RECALL_STORAGE_KEY } from '../recall/storage';
import type { StudyTask } from '../tasks/model';
import { loadTasks, TASK_STORAGE_KEY } from '../tasks/storage';
import { LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events';
import { recordAnchorId } from '../../shared/record-anchor-id';
import { isScopedLearningStorageEvent } from '../../shared/scoped-storage.ts';
import {
  createLearningOverviewQueues,
  type LearningOverviewQueues,
  type OverviewQueue,
} from './model';

const MODULE_STORAGE_KEYS = [
  TASK_STORAGE_KEY,
  RECALL_STORAGE_KEY,
  MISTAKE_STORAGE_KEY,
];

function readOverview(): LearningOverviewQueues {
  const tasks = loadTasks();
  const recall = loadRecallCards();
  const mistakes = loadMistakes();

  return createLearningOverviewQueues({
    tasks: tasks.tasks,
    recallCards: recall.cards,
    mistakes: mistakes.entries,
    taskWarning: tasks.warning,
    recallWarning: recall.warning,
    mistakeWarning: mistakes.warning,
  });
}

interface QueueSectionProps<T extends { id: string }> {
  id: string;
  title: string;
  countText: string;
  queue: OverviewQueue<T>;
  moduleHref: string;
  emptyMessage: string;
  emptyActionHref: string;
  emptyActionLabel: string;
  moreLabel: (count: number) => string;
  renderItem: (item: T) => ReactNode;
}

function QueueSection<T extends { id: string }>({
  id,
  title,
  countText,
  queue,
  moduleHref,
  emptyMessage,
  emptyActionHref,
  emptyActionLabel,
  moreLabel,
  renderItem,
}: QueueSectionProps<T>) {
  return (
    <section className="overview-queue" aria-labelledby={`${id}-title`}>
      <div className="overview-queue-heading">
        <h3 id={`${id}-title`}>{title}</h3>
        <p className="overview-count" aria-live="polite">{countText}</p>
      </div>

      {queue.count > 0 ? (
        <ul className="overview-list">
          {queue.items.map((item) => (
            <li key={item.id}>{renderItem(item)}</li>
          ))}
        </ul>
      ) : (
        <div className="overview-empty">
          <p>
            {queue.warning
              ? '暂时无法确认是否有待处理项；请进入模块查看本地数据提示。'
              : emptyMessage}
          </p>
          <a href={queue.warning ? moduleHref : emptyActionHref}>
            {queue.warning ? '打开对应模块' : emptyActionLabel}
          </a>
        </div>
      )}

      {queue.remaining > 0 && (
        <p className="overview-more">
          <a href={moduleHref}>{moreLabel(queue.remaining)}</a>
        </p>
      )}
    </section>
  );
}

export function LearningOverview() {
  const [queues, setQueues] = useState(() => readOverview());

  useEffect(() => {
    function refresh() {
      setQueues(readOverview());
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, MODULE_STORAGE_KEYS)) return;
      refresh();
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, refresh);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const warningSources = [
    queues.tasks.warning ? { label: '学习任务', href: '#learning-tasks' } : null,
    queues.recallCards.warning ? { label: 'Recall Studio', href: '#recall-studio' } : null,
    queues.mistakes.warning ? { label: '错题本', href: '#mistake-book' } : null,
  ].filter((source): source is { label: string; href: string } => source !== null);

  return (
    <section id="learning-overview" className="overview-section" aria-labelledby="overview-title">
      <div className="overview-heading">
        <div>
          <span className="section-kicker">现在可以继续的事</span>
          <h2 id="overview-title">学习总览</h2>
        </div>
        <p>这里只汇总你亲自保存的状态，不推算到期时间，也不记录学习时长或连续天数。</p>
      </div>

      {warningSources.length > 0 && (
        <p className="overview-warning" role="alert">
          部分本地数据未能完整读取；总览只显示可读取的条目。请打开
          {warningSources.map((source, index) => (
            <span key={source.href}>
              {index > 0 ? '、' : ' '}
              <a href={source.href}>{source.label}</a>
            </span>
          ))}
          查看详细提示。
        </p>
      )}

      <div className="overview-grid">
        <QueueSection<StudyTask>
          id="overview-tasks"
          title="学习任务"
          countText={`${queues.tasks.count} 项待完成`}
          queue={queues.tasks}
          moduleHref="#learning-tasks"
          emptyMessage="当前没有待完成任务。"
          emptyActionHref="#task-title"
          emptyActionLabel="添加一项学习任务"
          moreLabel={(count) => `还有 ${count} 项，查看完整任务清单`}
          renderItem={(task) => (
            <a
              className="overview-item-link"
              href={`#${recordAnchorId('task', task.id)}`}
              aria-label={`在学习任务中继续：${task.title}`}
            >
              {task.title}
            </a>
          )}
        />

        <QueueSection<RecallCard>
          id="overview-recall"
          title="Recall Studio"
          countText={`${queues.recallCards.count} 张再练一次`}
          queue={queues.recallCards}
          moduleHref="#recall-studio"
          emptyMessage="当前没有标记为“再练一次”的问答卡。"
          emptyActionHref="#recall-question"
          emptyActionLabel="添加一张问答卡"
          moreLabel={(count) => `还有 ${count} 张，查看问答卡列表`}
          renderItem={(card) => (
            <a
              className="overview-item-link"
              href={`#${recordAnchorId('recall', card.id)}`}
              aria-label={`打开待练问答卡：${card.question}`}
            >
              {card.question}
            </a>
          )}
        />

        <QueueSection<MistakeEntry>
          id="overview-mistakes"
          title="错题本"
          countText={`${queues.mistakes.count} 条待复习`}
          queue={queues.mistakes}
          moduleHref="#mistake-book"
          emptyMessage="当前没有标记为待复习的错题。"
          emptyActionHref="#mistake-question"
          emptyActionLabel="记录一道错题"
          moreLabel={(count) => `还有 ${count} 条，查看错题列表`}
          renderItem={(entry) => (
            <a
              className="overview-item-link overview-item-with-note"
              href={`#${recordAnchorId('mistake', entry.id)}`}
              aria-label={`打开待复习错题：${entry.question}`}
            >
              <span>{entry.question}</span>
              <span className="overview-item-note">知识点：{entry.knowledgePoint}</span>
            </a>
          )}
        />
      </div>
    </section>
  );
}
