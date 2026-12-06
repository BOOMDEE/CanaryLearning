import { useEffect, useState } from 'react';
import { createStudyTask, deleteStudyTask, toggleStudyTask, type StudyTask } from './features/tasks/model';
import { TaskForm } from './features/tasks/task-form';
import { TaskList } from './features/tasks/task-list';
import { loadTasks, saveTasks, TASK_STORAGE_KEY } from './features/tasks/storage';
import { RecallStudio } from './features/recall/recall-studio';
import { MistakeBook } from './features/mistakes/mistake-book';
import { LearningOverview } from './features/overview/learning-overview';
import { KnowledgeSpace } from './features/knowledge-space/knowledge-space';
import { PodcastStudio } from './features/podcast-studio/podcast-studio';
import { DataExport } from './features/data-export/data-export';
import { DataImport } from './features/data-export/data-import';
import { DataHealthCheck } from './features/data-export/data-health-check';
import { LOCAL_DATA_CHANGED_EVENT } from './shared/local-data-events.ts';
import { isScopedLearningStorageEvent } from './shared/scoped-storage.ts';
import { AuthApp } from './features/auth/auth-app';
import type { AuthUser } from './features/auth/auth-api';
import { CloudSyncPanel } from './features/auth/cloud-sync-panel';

interface LearningWorkspaceProps {
  user: AuthUser;
  onLogout: () => void;
}

function LearningWorkspace({ user, onLogout }: LearningWorkspaceProps) {
  const [initialState] = useState(() => loadTasks());
  const [tasks, setTasks] = useState<StudyTask[]>(initialState.tasks);
  const [storageWarning, setStorageWarning] = useState(initialState.warning);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    function refreshTasks(message: string) {
      const latestState = loadTasks();
      setTasks(latestState.tasks);
      setStorageWarning(latestState.warning);
      setAnnouncement(message);
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, [TASK_STORAGE_KEY], user.githubId)) return;
      refreshTasks('任务已在其他标签页更新。');
    }

    function handleLocalDataChange() {
      refreshTasks('本地任务已更新。');
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  function commitTasks(nextTasks: StudyTask[], successMessage: string): boolean {
    if (storageWarning) {
      const message = '本次操作未保存；当前本地数据未能完整读取。请先恢复或修复数据后刷新重试。';
      setStorageWarning((currentWarning) =>
        currentWarning?.includes(message) ? currentWarning : `${currentWarning} ${message}`,
      );
      setAnnouncement('任务未保存；本地数据未能完整读取。');
      return false;
    }

    try {
      saveTasks(nextTasks);
      setTasks(nextTasks);
      setStorageWarning(null);
      setAnnouncement(successMessage);
      return true;
    } catch {
      setStorageWarning('无法保存到此浏览器。请检查存储空间或浏览器设置；这次操作尚未保存。');
      setAnnouncement('任务未保存。');
      return false;
    }
  }

  function handleCreate(title: string): boolean {
    const task = createStudyTask(title);
    return commitTasks([...tasks, task], `已添加任务：${task.title}`);
  }

  function handleToggle(taskId: string) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;

    const nextTasks = toggleStudyTask(tasks, taskId);
    const message = task.completed
      ? `已恢复待完成：${task.title}`
      : `已完成：${task.title}`;
    commitTasks(nextTasks, message);
  }

  function handleDelete(taskId: string) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;

    commitTasks(deleteStudyTask(tasks, taskId), `已删除任务：${task.title}`);
  }

  return (
    <div className="app-shell">
        <header className="topbar">
          <a className="brand" href="#main-content" aria-label="CanaryLearning 学习任务主页">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M7.5 20.7c0-7.1 4.4-12 14.5-13.2-.2 10.2-5.1 17.1-12.2 17.1-1.7 0-2.3-1.4-2.3-3.9Z" />
              <path d="M8.5 24.2c3.7-4.8 7.4-8 12.2-11.2" />
              <path d="M20.1 7.8c2.4.3 4.1 1.1 5.3 2.8" />
            </svg>
          </span>
          <span className="brand-name">CanaryLearning</span>
        </a>
          <div className="account-controls">
            {user.avatarUrl ? (
              <img className="account-avatar" src={user.avatarUrl} alt="" />
            ) : (
              <span className="account-avatar account-avatar-fallback" aria-hidden="true">
                {user.login.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="account-name" title={`GitHub @${user.login}`}>@{user.login}</span>
            {user.isAdmin && <a className="button button-tertiary" href="/admin">管理员区域</a>}
            <button className="button button-secondary account-logout" type="button" onClick={onLogout}>
              退出登录
            </button>
          </div>
        </header>

      <main id="main-content" className="main-content">
        <section className="page-intro" aria-labelledby="page-title">
          <span className="page-eyebrow">LEARNING HUB</span>
          <h1 id="page-title">学习总览</h1>
          <p>从未完成的任务、想再练的卡片和待复习错题中，找到可以继续的一步。</p>
        </section>

        <CloudSyncPanel userId={user.githubId} />

        <nav className="section-nav" aria-label="学习区域">
          <a href="#learning-overview">学习总览</a>
          <a href="#learning-tasks">学习任务</a>
          <a href="#recall-studio">Recall Studio</a>
          <a href="#mistake-book">错题本</a>
          <a href="#knowledge-space">Knowledge Space</a>
          <a href="#podcast-studio">Podcast Studio</a>
          <a href="#local-data-health">数据健康</a>
          <a href="#local-data-backup">数据备份</a>
        </nav>

        <LearningOverview />

        {storageWarning && (
          <p className="storage-warning" role="alert">
            <span className="warning-symbol" aria-hidden="true">!</span>
            {storageWarning}
          </p>
        )}

        <div className="workspace-grid">
          <TaskList tasks={tasks} onToggle={handleToggle} onDelete={handleDelete} />
          <aside className="composer-column" aria-label="添加学习任务">
            <TaskForm onCreate={handleCreate} />
            <p className="local-note">任务保存在当前账号的本机分区；云端同步状态见上方。</p>
          </aside>
        </div>

        <RecallStudio expectedGithubId={user.githubId} />
        <MistakeBook />
        <KnowledgeSpace />
        <PodcastStudio />
        <DataHealthCheck />
        <DataExport />
        <DataImport />

        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {announcement}
        </p>
      </main>

      <footer className="footer">
        <span>CanaryLearning</span>
        <span>让学习有迹可循</span>
      </footer>
    </div>
  );
}

export function App() {
  return (
    <AuthApp>
      {(user, onLogout) => (
        <LearningWorkspace key={user.id} user={user} onLogout={onLogout} />
      )}
    </AuthApp>
  );
}
