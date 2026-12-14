import { useEffect, useState } from 'react';
import { createStudyTask, deleteStudyTask, toggleStudyTask, type StudyTask } from './features/tasks/model';
import { TaskForm } from './features/tasks/task-form';
import { TaskList } from './features/tasks/task-list';
import { loadTasks, saveTasks, TASK_STORAGE_KEY } from './features/tasks/storage';
import { RecallStudio } from './features/recall/recall-studio';
import { createRecallCard, type RecallCard } from './features/recall/model';
import { loadRecallCards, saveRecallCards } from './features/recall/storage';
import { MistakeBook } from './features/mistakes/mistake-book';
import { LearningDashboard } from './features/overview/learning-dashboard';
import { KnowledgeSpace } from './features/knowledge-space/knowledge-space';
import { PodcastStudio } from './features/podcast-studio/podcast-studio';
import { DataExport } from './features/data-export/data-export';
import { DataImport } from './features/data-export/data-import';
import { DataHealthCheck } from './features/data-export/data-health-check';
import { LOCAL_DATA_CHANGED_EVENT } from './shared/local-data-events.ts';
import { isScopedLearningStorageEvent } from './shared/scoped-storage.ts';
import { AuthApp } from './features/auth/auth-app';
import type { AuthUser, ClozeAiExerciseDraft } from './features/auth/auth-api';
import { CloudSyncPanel } from './features/auth/cloud-sync-panel';
import { ProfileForm } from './features/profile/profile-form';
import { loadUserProfile, saveUserProfile } from './features/profile/storage';
import type { UserProfile } from './features/profile/model';
import { clozeDraftToRecallText } from './features/outline/cloze-studio';
import { ClozeStudio } from './features/outline/cloze-studio';

interface LearningWorkspaceProps {
  user: AuthUser;
  onLogout: () => void;
}

type WorkspacePage =
  | 'dashboard'
  | 'tasks'
  | 'outline'
  | 'recall'
  | 'mistakes'
  | 'knowledge'
  | 'podcast'
  | 'data'
  | 'profile';

const NAV_GROUPS: Array<{ label: string; items: Array<{ id: WorkspacePage; label: string; index: string }> }> = [
  {
    label: '学习',
    items: [
      { id: 'dashboard', label: '学习看板', index: '01' },
      { id: 'tasks', label: '学习单元', index: '02' },
      { id: 'outline', label: '提纲挖空', index: '03' },
      { id: 'recall', label: 'Recall Studio', index: '04' },
      { id: 'mistakes', label: '错题回顾', index: '05' },
    ],
  },
  {
    label: '资料与工具',
    items: [
      { id: 'knowledge', label: 'Knowledge Space', index: '06' },
      { id: 'podcast', label: 'Podcast Studio', index: '07' },
      { id: 'data', label: '数据与备份', index: '08' },
      { id: 'profile', label: '我的 Profile', index: '09' },
    ],
  },
];

const PAGE_COPY: Record<WorkspacePage, { title: string; description: string; eyebrow: string }> = {
  dashboard: {
    title: '学习看板',
    description: '沿着自己的学习路径继续；这里汇总任务、主动回忆和待复习错题。',
    eyebrow: 'LEARNING PATH',
  },
  tasks: {
    title: '学习单元',
    description: '把接下来要学的内容写成单元；完成状态由你亲自更新。',
    eyebrow: 'YOUR UNITS',
  },
  outline: {
    title: '提纲挖空',
    description: '上传或粘贴自己的提纲，生成可逐字核对、可打印的填空练习。',
    eyebrow: 'STUDY MATERIAL',
  },
  recall: {
    title: 'Recall Studio',
    description: '创建问答卡、调整 Workers AI 模型，或通过主动回忆巩固内容。',
    eyebrow: 'ACTIVE RECALL',
  },
  mistakes: {
    title: '错题回顾',
    description: '重新查看你记录的错题和知识点；不自动推断学习结果。',
    eyebrow: 'REVIEW AGAIN',
  },
  knowledge: {
    title: 'Knowledge Space',
    description: '整理自己的知识条目，并保留它们之间的联系。',
    eyebrow: 'KNOWLEDGE SPACE',
  },
  podcast: {
    title: 'Podcast Studio',
    description: '把学习内容整理成可收听的短节目。',
    eyebrow: 'LISTEN & LEARN',
  },
  data: {
    title: '数据与备份',
    description: '查看本地数据状态、导入或导出备份，并管理云端同步。',
    eyebrow: 'YOUR DATA',
  },
  profile: {
    title: '我的 Profile',
    description: '调整学习助手的称呼和你的学习背景；此资料只保存在当前账号的本机空间。',
    eyebrow: 'YOUR PROFILE',
  },
};

function pageFromHash(hash: string): WorkspacePage {
  const target = decodeURIComponent(hash.replace(/^#/u, '')).toLowerCase();
  if (!target) return 'dashboard';
  if (['dashboard', 'learning-overview'].includes(target)) return 'dashboard';
  if (['tasks', 'learning-tasks', 'task-title'].includes(target) || target.startsWith('task-')) return 'tasks';
  if (['outline', 'cloze', 'cloze-print-area'].includes(target)) return 'outline';
  if (['recall', 'recall-studio', 'recall-question', 'ai-settings'].includes(target) || target.startsWith('recall-')) return 'recall';
  if (['mistakes', 'mistake-book', 'mistake-question'].includes(target) || target.startsWith('mistake-')) return 'mistakes';
  if (['knowledge', 'knowledge-space'].includes(target)) return 'knowledge';
  if (['podcast', 'podcast-studio'].includes(target)) return 'podcast';
  if (['data', 'local-data-health', 'local-data-backup'].includes(target)) return 'data';
  if (target === 'profile') return 'profile';
  return 'dashboard';
}

function readProfile(githubId: string): UserProfile | null {
  try {
    return loadUserProfile(githubId);
  } catch {
    return null;
  }
}

function LearningWorkspace({ user, onLogout }: LearningWorkspaceProps) {
  const [initialState] = useState(() => loadTasks());
  const [tasks, setTasks] = useState<StudyTask[]>(initialState.tasks);
  const [storageWarning, setStorageWarning] = useState(initialState.warning);
  const [announcement, setAnnouncement] = useState('');
  const [profile, setProfile] = useState(() => readProfile(user.githubId));
  const [profileWarning, setProfileWarning] = useState(() =>
    readProfile(user.githubId) === null ? '无法读取 Profile 本地资料；请重新登录确认资料状态。' : '',
  );
  const [activePage, setActivePage] = useState<WorkspacePage>(() => pageFromHash(window.location.hash));

  useEffect(() => {
    function refreshTasks(message: string) {
      const latestState = loadTasks();
      setTasks(latestState.tasks);
      setStorageWarning(latestState.warning);
      setAnnouncement(message);
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, [TASK_STORAGE_KEY], user.githubId)) return;
      refreshTasks('学习单元已在其他标签页更新。');
    }

    function handleLocalDataChange() {
      refreshTasks('本地学习单元已更新。');
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [user.githubId]);

  useEffect(() => {
    function syncPageFromHash() {
      setActivePage(pageFromHash(window.location.hash));
    }
    window.addEventListener('hashchange', syncPageFromHash);
    return () => window.removeEventListener('hashchange', syncPageFromHash);
  }, []);

  useEffect(() => {
    document.title = `${PAGE_COPY[activePage].title} · CanaryLearning`;
    const target = decodeURIComponent(window.location.hash.replace(/^#/u, ''));
    if (!target || target === activePage || target === 'dashboard') return;
    window.requestAnimationFrame(() => {
      const element = document.getElementById(target);
      if (element) {
        element.scrollIntoView({ block: 'center' });
        if (element instanceof HTMLElement && element.tabIndex >= 0) element.focus({ preventScroll: true });
      }
    });
  }, [activePage]);

  function commitTasks(nextTasks: StudyTask[], successMessage: string): boolean {
    if (storageWarning) {
      const message = '本次操作未保存；当前本地数据未能完整读取。请先恢复或修复数据后刷新重试。';
      setStorageWarning((currentWarning) =>
        currentWarning?.includes(message) ? currentWarning : `${currentWarning} ${message}`,
      );
      setAnnouncement('学习单元未保存；本地数据未能完整读取。');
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
      setAnnouncement('学习单元未保存。');
      return false;
    }
  }

  function handleCreate(title: string): boolean {
    const task = createStudyTask(title);
    return commitTasks([...tasks, task], `已添加学习单元：${task.title}`);
  }

  function handleToggle(taskId: string) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    const nextTasks = toggleStudyTask(tasks, taskId);
    const message = task.completed ? `已恢复待完成：${task.title}` : `已完成：${task.title}`;
    commitTasks(nextTasks, message);
  }

  function handleDelete(taskId: string) {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    commitTasks(deleteStudyTask(tasks, taskId), `已删除学习单元：${task.title}`);
  }

  function handleProfileSave(nextProfile: UserProfile) {
    saveUserProfile(user.githubId, nextProfile);
    setProfile(nextProfile);
    setProfileWarning('');
    setAnnouncement('Profile 已保存在当前账号的本机空间。');
  }

  function handleAddClozeToRecall(exercises: ClozeAiExerciseDraft[]): boolean {
    const current = loadRecallCards();
    if (current.warning) return false;
    const newCards: RecallCard[] = exercises.map((exercise) => {
      const content = clozeDraftToRecallText(exercise);
      return createRecallCard(content.question, content.answer);
    });
    try {
      saveRecallCards([...current.cards, ...newCards]);
      setAnnouncement(`已将 ${newCards.length} 张填空题加入 Recall Studio。`);
      return true;
    } catch {
      return false;
    }
  }

  function goToPage(page: WorkspacePage) {
    if (window.location.hash === `#${page}`) {
      setActivePage(page);
      return;
    }
    window.location.hash = page;
  }

  const pageCopy = PAGE_COPY[activePage];

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">跳到当前页面内容</a>
      <header className="topbar">
        <a className="brand" href="#dashboard" aria-label="CanaryLearning 学习看板">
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

      <div className="workspace-frame">
        <aside className="workspace-sidebar" aria-label="学习工作区侧边栏">
          <div className="sidebar-heading">
            <span className="sidebar-caption">学习空间</span>
            <strong>{profile?.agentName ?? '我的学习助手'}</strong>
          </div>
          <nav className="workspace-nav" aria-label="主导航">
            {NAV_GROUPS.map((group) => (
              <div className="nav-group" key={group.label}>
                <p className="nav-group-label">{group.label}</p>
                <ul>
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        className={activePage === item.id ? 'is-active' : undefined}
                        aria-current={activePage === item.id ? 'page' : undefined}
                      >
                        <span className="nav-index" aria-hidden="true">{item.index}</span>
                        <span>{item.label}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
          <p className="sidebar-local-note">学习内容按账号保存在本机；模型偏好与 Profile 不进入学习数据备份。</p>
        </aside>

        <main id="main-content" className="main-content" tabIndex={-1}>
          <section className="page-intro" aria-labelledby="page-title">
            <span className="page-eyebrow">{pageCopy.eyebrow}</span>
            <h1 id="page-title">{pageCopy.title}</h1>
            <p>{pageCopy.description}</p>
          </section>

          {activePage === 'dashboard' && <LearningDashboard tasks={tasks} profile={profile} />}

          {activePage === 'tasks' && (
            <section id="learning-tasks" className="task-page" aria-labelledby="tasks-page-title">
              <header className="task-page-heading">
                <div>
                  <span className="section-kicker">单元路径</span>
                  <h2 id="tasks-page-title">你的学习单元</h2>
                  <p>每个单元是一项由你创建的学习任务；勾选后才会标记完成。</p>
                </div>
                <a className="text-link" href="#dashboard">返回学习看板</a>
              </header>
              {storageWarning && <p className="storage-warning" role="alert">{storageWarning}</p>}
              <div className="workspace-grid">
                <TaskList tasks={tasks} onToggle={handleToggle} onDelete={handleDelete} />
                <aside className="composer-column" aria-label="添加学习单元">
                  <TaskForm onCreate={handleCreate} />
                  <p className="local-note">任务保存在当前账号的本机分区；云端同步状态见“数据与备份”。</p>
                </aside>
              </div>
            </section>
          )}

          {activePage === 'outline' && (
            <ClozeStudio
              expectedGithubId={user.githubId}
              onAddToRecall={handleAddClozeToRecall}
              onGoToRecall={() => goToPage('recall')}
            />
          )}
          {activePage === 'recall' && <RecallStudio expectedGithubId={user.githubId} />}
          {activePage === 'mistakes' && <MistakeBook />}
          {activePage === 'knowledge' && <KnowledgeSpace />}
          {activePage === 'podcast' && <PodcastStudio />}

          {activePage === 'data' && (
            <section className="data-page" aria-label="数据与备份">
              <CloudSyncPanel userId={user.githubId} />
              <DataHealthCheck />
              <div className="data-backup-layout">
                <DataExport />
                <DataImport />
              </div>
            </section>
          )}

          {activePage === 'profile' && (
            <section className="profile-page" aria-labelledby="profile-page-heading">
              <div className="profile-page-heading">
                <span className="section-kicker">本机账号资料</span>
                <h2 id="profile-page-heading">你的学习 Profile</h2>
                <p>仅保留称呼、学习阶段、科目或主题和目标。这里不会收集电话或地址。</p>
              </div>
              {profileWarning && <p className="storage-warning" role="alert">{profileWarning}</p>}
              {profile && <ProfileForm key={profile.agentName + profile.userName} initialProfile={profile} onSave={handleProfileSave} submitLabel="保存修改" />}
            </section>
          )}

          <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
        </main>
      </div>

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
