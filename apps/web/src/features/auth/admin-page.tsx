import { useEffect, useState } from 'react';
import { ApiRequestError, getAdminOverview, type AdminOverviewResponse, type AuthUser } from './auth-api';

interface AdminPageProps {
  user: AuthUser;
  onLogout: () => void;
}

function formatDate(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return '日期不可用';
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' }).format(new Date(timestamp));
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function AdminPage({ user, onLogout }: AdminPageProps) {
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const pageSize = 50;

  async function loadPage(offset: number) {
    setLoading(true);
    setError(null);
    try {
      setOverview(await getAdminOverview(pageSize, offset, user.githubId));
    } catch (reason) {
      if (reason instanceof ApiRequestError && reason.status === 403) {
        setError('当前账号没有管理员权限。');
      } else if (reason instanceof Error) {
        setError(reason.message);
      } else {
        setError('管理员信息暂时无法读取。');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPage(0);
  }, [user.githubId]);

  const offset = overview?.pagination.offset ?? 0;
  const total = overview?.pagination.total ?? 0;

  return (
    <main className="admin-page">
      <header className="admin-header">
        <a className="brand" href="/" aria-label="返回 CanaryLearning 学习空间">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M7.5 20.7c0-7.1 4.4-12 14.5-13.2-.2 10.2-5.1 17.1-12.2 17.1-1.7 0-2.3-1.4-2.3-3.9Z" />
              <path d="M8.5 24.2c3.7-4.8 7.4-8 12.2-11.2" />
              <path d="M20.1 7.8c2.4.3 4.1 1.1 5.3 2.8" />
            </svg>
          </span>
          <span className="brand-name">CanaryLearning</span>
        </a>
        <div className="admin-header-account">
          <span>管理员 · @{user.login}</span>
          <a className="button button-secondary" href="/">返回学习空间</a>
          <button className="button button-tertiary" type="button" onClick={onLogout}>退出登录</button>
        </div>
      </header>

      <section className="admin-content" aria-labelledby="admin-title">
        <p className="page-eyebrow">ACCOUNT ADMINISTRATION</p>
        <h1 id="admin-title">账号与整体运行概况</h1>
        <p className="admin-intro">
          此区域只提供账号资料与聚合统计。管理员接口不提供个人学习记录、笔记、错题、卡片或播客内容读取能力。
        </p>

        {error && (
          <div className="auth-alert" role="alert">
            <p>{error}</p>
            <button className="button button-secondary" type="button" onClick={() => void loadPage(offset)}>
              重试
            </button>
          </div>
        )}

        {loading && <p className="admin-loading" aria-live="polite">正在读取账号和汇总统计……</p>}

        {overview && !loading && (
          <>
            <section className="admin-statistics" aria-label="聚合统计">
              <div className="admin-stat">
                <span>账号总数</span>
                <strong>{overview.statistics.totalAccounts.toLocaleString('zh-CN')}</strong>
              </div>
              <div className="admin-stat">
                <span>已有云端快照的账号</span>
                <strong>{overview.statistics.syncedAccounts.toLocaleString('zh-CN')}</strong>
              </div>
              <div className="admin-stat">
                <span>当前快照合计体积</span>
                <strong>{formatBytes(overview.statistics.currentSnapshotBytes)}</strong>
              </div>
            </section>

            <section className="admin-accounts" aria-labelledby="account-list-title">
              <div className="admin-section-heading">
                <div>
                  <h2 id="account-list-title">账号列表</h2>
                  <p>按最近创建时间排列；这里只显示 GitHub 公开账号信息。</p>
                </div>
                <span>{total.toLocaleString('zh-CN')} 个账号</span>
              </div>

              {overview.accounts.length === 0 ? (
                <p className="admin-empty">目前没有可显示的账号。</p>
              ) : (
                <ul className="admin-account-list">
                  {overview.accounts.map((account) => (
                    <li className="admin-account-row" key={account.githubId}>
                      {account.avatarUrl ? (
                        <img className="admin-avatar" src={account.avatarUrl} alt="" loading="lazy" />
                      ) : (
                        <span className="admin-avatar admin-avatar-fallback" aria-hidden="true">
                          {account.login.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div className="admin-account-copy">
                        <strong>{account.displayName || account.login}</strong>
                        <span>@{account.login} · GitHub ID {account.githubId}</span>
                      </div>
                      <time dateTime={account.createdAt}>{formatDate(account.createdAt)} 加入</time>
                    </li>
                  ))}
                </ul>
              )}

              <nav className="admin-pagination" aria-label="账号列表分页">
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={offset <= 0 || loading}
                  onClick={() => void loadPage(Math.max(0, offset - pageSize))}
                >
                  上一页
                </button>
                <span>
                  {total === 0 ? '0 个账号' : `${offset + 1}–${Math.min(offset + pageSize, total)} / ${total}`}
                </span>
                <button
                  className="button button-secondary"
                  type="button"
                  disabled={offset + pageSize >= total || loading}
                  onClick={() => void loadPage(offset + pageSize)}
                >
                  下一页
                </button>
              </nav>
            </section>
          </>
        )}
      </section>
    </main>
  );
}
