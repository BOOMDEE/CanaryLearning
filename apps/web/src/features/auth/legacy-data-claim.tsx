import type { AuthUser } from './auth-api';

interface LegacyDataClaimPageProps {
  user: AuthUser;
  accountHasData: boolean;
  error: string | null;
  onClaim: () => void;
  onKeepSeparate: () => void;
}

export function LegacyDataClaimPage({
  user,
  accountHasData,
  error,
  onClaim,
  onKeepSeparate,
}: LegacyDataClaimPageProps) {
  return (
    <main className="legacy-claim-page" aria-labelledby="legacy-claim-title">
      <a className="brand" href="/" aria-label="CanaryLearning">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" fill="none">
            <path d="M7.5 20.7c0-7.1 4.4-12 14.5-13.2-.2 10.2-5.1 17.1-12.2 17.1-1.7 0-2.3-1.4-2.3-3.9Z" />
            <path d="M8.5 24.2c3.7-4.8 7.4-8 12.2-11.2" />
            <path d="M20.1 7.8c2.4.3 4.1 1.1 5.3 2.8" />
          </svg>
        </span>
        <span className="brand-name">CanaryLearning</span>
      </a>

      <section className="legacy-claim-content">
        <p className="page-eyebrow">DATA OWNERSHIP</p>
        <h1 id="legacy-claim-title">先确认旧资料属于哪个空间</h1>
        <p>
          发现此浏览器里有尚未关联账号的学习资料。当前登录账号是 <strong>@{user.login}</strong>。
          为避免把上一位使用者的数据误放进这个账号，资料不会自动显示或上传。
        </p>

        <div className="legacy-claim-note">
          <h2>你可以选择</h2>
          <ul>
            <li>复制并认领：把旧匿名资料复制到此 GitHub 账号的独立本机空间，原匿名资料仍保留；云端同步稍后会单独检查版本。</li>
            <li>暂不认领：保留旧资料原样，进入此账号自己的空间；两边不会互相读取。</li>
          </ul>
        </div>

        {accountHasData && (
          <p className="auth-notice" role="status">
            此账号的本机空间已经有学习资料，因此不能直接复制旧资料覆盖；请先进入账号空间，或暂时保持两边分开。
          </p>
        )}
        {error && <p className="auth-alert" role="alert">{error}</p>}

        <div className="legacy-claim-actions">
          <button
            className="button button-primary"
            type="button"
            disabled={accountHasData}
            onClick={onClaim}
          >
            复制并认领到 @{user.login}
          </button>
          <button className="button button-secondary" type="button" onClick={onKeepSeparate}>
            保持分开，继续进入账号空间
          </button>
        </div>
      </section>
    </main>
  );
}
