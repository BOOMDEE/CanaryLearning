import { useEffect, useState } from 'react';
import type { UserProfile } from '../profile/model';
import type { StudyTask } from '../tasks/model';
import { LearningOverview } from './learning-overview';
import { loadRecallCards, RECALL_STORAGE_KEY } from '../recall/storage';
import { loadMistakes, MISTAKE_STORAGE_KEY } from '../mistakes/storage';
import { LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events';
import { isScopedLearningStorageEvent } from '../../shared/scoped-storage';

interface LearningDashboardProps {
  tasks: StudyTask[];
  profile: UserProfile | null;
}

function countPendingRecall(): number {
  return loadRecallCards().cards.filter((card) => card.status === 'again').length;
}

function countPendingMistakes(): number {
  return loadMistakes().entries.length;
}

export function LearningDashboard({ tasks, profile }: LearningDashboardProps) {
  const [againCount, setAgainCount] = useState(countPendingRecall);
  const [mistakeCount, setMistakeCount] = useState(countPendingMistakes);

  useEffect(() => {
    function refresh() {
      setAgainCount(countPendingRecall());
      setMistakeCount(countPendingMistakes());
    }
    function onStorage(event: StorageEvent) {
      if (
        isScopedLearningStorageEvent(event.key, [RECALL_STORAGE_KEY, MISTAKE_STORAGE_KEY])
      ) refresh();
    }
    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const completedCount = tasks.filter((task) => task.completed).length;
  const nextTask = tasks.find((task) => !task.completed) ?? null;
  const continueTarget = nextTask ? 'tasks' : againCount > 0 ? 'recall' : mistakeCount > 0 ? 'mistakes' : 'tasks';
  const continueLabel = nextTask
    ? '继续学习任务'
    : againCount > 0
      ? '继续主动回忆'
      : mistakeCount > 0
        ? '开始错题回顾'
        : tasks.length > 0
          ? '开启新的学习单元'
          : '创建第一个学习单元';

  return (
    <div className="learning-dashboard">
      <section className="dashboard-hero" aria-labelledby="dashboard-hero-title">
        <div className="dashboard-hero-copy">
          <span className="section-kicker">今天的一小步</span>
          <h2 id="dashboard-hero-title">
            {profile ? `${profile.userName}，和 ${profile.agentName} 继续学一点。` : '继续学一点。'}
          </h2>
          <p>
            {nextTask
              ? `下一步：${nextTask.title}`
              : againCount > 0
                ? `有 ${againCount} 张卡片等你再练一次。`
                : mistakeCount > 0
                  ? `有 ${mistakeCount} 条错题可以复习。`
                  : '学习路径由你保存的任务组成，不会替你编造进度。'}
          </p>
          <a className="button button-primary dashboard-continue" href={`#${continueTarget}`}>
            {continueLabel}
          </a>
        </div>
        <div className="dashboard-progress" aria-label={`学习任务完成 ${completedCount} 项，共 ${tasks.length} 项`}>
          <span className="dashboard-progress-label">学习单元</span>
          <strong>{completedCount}<span> / {tasks.length}</span></strong>
          <span className="dashboard-progress-caption">已完成任务</span>
        </div>
      </section>

      <section className="unit-path-section" aria-labelledby="unit-path-title">
        <div className="unit-path-heading">
          <div>
            <span className="section-kicker">循序渐进</span>
            <h2 id="unit-path-title">你的学习路径</h2>
          </div>
          <a href="#tasks" className="text-link">管理学习单元</a>
        </div>
        {tasks.length === 0 ? (
          <div className="unit-path-empty">
            <p>这里会按你的任务显示单元进度。当前没有学习任务，先写下下一步要学的内容吧。</p>
            <a className="button button-secondary" href="#tasks">添加学习任务</a>
          </div>
        ) : (
          <ol className="unit-progress-path">
            {tasks.map((task, index) => (
              <li className={`unit-progress-step${task.completed ? ' is-complete' : ''}`} key={task.id}>
                <span className="unit-step-marker" aria-hidden="true">{task.completed ? '✓' : index + 1}</span>
                <div className="unit-step-copy">
                  <span className="unit-step-label">单元 {index + 1}</span>
                  <strong>{task.title}</strong>
                  <span className="unit-step-status">{task.completed ? '已完成' : '待继续'}</span>
                </div>
                {!task.completed && (
                  <a href="#tasks" className="unit-step-action" aria-label={`继续学习单元：${task.title}`}>
                    继续
                  </a>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <LearningOverview />

      <section className="dashboard-shortcuts" aria-label="学习工具快捷入口">
        <a href="#outline" className="dashboard-shortcut">
          <span>01</span><strong>从提纲生成填空</strong><small>上传或粘贴自己的材料</small>
        </a>
        <a href="#mistakes" className="dashboard-shortcut">
          <span>02</span><strong>回顾错题</strong><small>{mistakeCount} 条待复习</small>
        </a>
      </section>
    </div>
  );
}
