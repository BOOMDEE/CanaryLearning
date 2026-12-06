import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AdminPage } from './admin-page';
import { getAuthAvailability, getAuthSession, endSession, type AuthUser } from './auth-api';
import { AuthLoadingPage, SignInPage } from './auth-pages';
import { LegacyDataClaimPage } from './legacy-data-claim';
import {
  claimLegacyAnonymousLearningData,
  getAccountSetupChoice,
  hasAccountLearningData,
  hasLegacyAnonymousLearningData,
  saveAccountSetupChoice,
  setLearningStorageAccount,
} from '../../shared/scoped-storage';

const SESSION_CHANGE_SIGNAL = 'canarylearning-auth-session-change';

type AuthView =
  | { kind: 'loading' }
  | { kind: 'sign-in'; available: boolean; error: string | null }
  | { kind: 'claim'; user: AuthUser; accountHasData: boolean; error: string | null }
  | { kind: 'authenticated'; user: AuthUser }
  | { kind: 'error'; message: string };

interface AuthAppProps {
  children: (user: AuthUser, onLogout: () => void) => ReactNode;
}

function describeServiceError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return '暂时无法确认登录状态，请检查连接后重试。';
}

function announceSessionChange(): void {
  try {
    window.localStorage.setItem(SESSION_CHANGE_SIGNAL, String(Date.now()));
  } catch {
    // Focus/visibility checks still revalidate the shared session cookie.
  }
}

export function AuthApp({ children }: AuthAppProps) {
  const [view, setView] = useState<AuthView>({ kind: 'loading' });
  const activeUserId = useRef<string | null>(null);
  const refreshInFlight = useRef(false);
  const viewRef = useRef(view);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const refreshSession = useCallback(async () => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    try {
      const [session, availability] = await Promise.all([
        getAuthSession(),
        getAuthAvailability().catch(() => ({ available: false })),
      ]);
      const available = availability.available;

      if (!session.authenticated || !session.user) {
        activeUserId.current = null;
        setLearningStorageAccount(null);
        setView({ kind: 'sign-in', available, error: null });
        return;
      }

      const user = session.user;
      if (activeUserId.current === user.id) {
        setView((current) => {
          if (current.kind === 'claim') return { ...current, user };
          if (current.kind === 'authenticated') return { kind: 'authenticated', user };
          return current;
        });
        return;
      }

      setLearningStorageAccount(user.githubId);
      activeUserId.current = user.id;
      const setupChoice = getAccountSetupChoice(user.githubId);
      if (setupChoice === null && hasLegacyAnonymousLearningData()) {
        setView({
          kind: 'claim',
          user,
          accountHasData: hasAccountLearningData(user.githubId),
          error: null,
        });
        return;
      }
      setView({ kind: 'authenticated', user });
    } catch (error) {
      activeUserId.current = null;
      setLearningStorageAccount(null);
      setView({ kind: 'error', message: describeServiceError(error) });
    } finally {
      refreshInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    const initialCheck = async () => {
      await refreshSession();
      if (disposed) return;
    };
    void initialCheck();

    const revalidateWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshSession();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === SESSION_CHANGE_SIGNAL) void refreshSession();
    };
    const interval = window.setInterval(() => void refreshSession(), 30_000);
    window.addEventListener('focus', revalidateWhenVisible);
    document.addEventListener('visibilitychange', revalidateWhenVisible);
    window.addEventListener('storage', handleStorage);

    return () => {
      disposed = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', revalidateWhenVisible);
      document.removeEventListener('visibilitychange', revalidateWhenVisible);
      window.removeEventListener('storage', handleStorage);
    };
  }, [refreshSession]);

  const handleLogout = useCallback(async () => {
    try {
      await endSession();
      activeUserId.current = null;
      setLearningStorageAccount(null);
      setView({ kind: 'sign-in', available: true, error: null });
      announceSessionChange();
    } catch (error) {
      setView({ kind: 'error', message: `退出登录未成功：${describeServiceError(error)}` });
    }
  }, []);

  const chooseLegacyData = useCallback((choice: 'claimed' | 'kept-separate') => {
    const current = viewRef.current;
    if (current.kind !== 'claim') return;
    try {
      if (choice === 'claimed') {
        if (current.accountHasData) {
          throw new Error('此账号的本机空间已有数据；为避免覆盖，没有复制旧匿名资料。');
        }
        claimLegacyAnonymousLearningData(current.user.githubId);
      }
      saveAccountSetupChoice(current.user.githubId, choice);
      setView({ kind: 'authenticated', user: current.user });
    } catch (error) {
      setView({
        ...current,
        error: describeServiceError(error),
      });
    }
  }, []);

  if (view.kind === 'loading') return <AuthLoadingPage />;
  if (view.kind === 'error') {
    return (
      <main className="auth-error-page">
        <h1>暂时无法确认登录状态</h1>
        <p role="alert">{view.message}</p>
        <button className="button button-primary" type="button" onClick={() => void refreshSession()}>
          重新检查
        </button>
      </main>
    );
  }
  if (view.kind === 'sign-in') {
    return (
      <SignInPage
        oauthAvailable={view.available}
        serviceError={view.error}
        onRetry={() => void refreshSession()}
      />
    );
  }
  if (view.kind === 'claim') {
    return (
      <LegacyDataClaimPage
        user={view.user}
        accountHasData={view.accountHasData}
        error={view.error}
        onClaim={() => chooseLegacyData('claimed')}
        onKeepSeparate={() => chooseLegacyData('kept-separate')}
      />
    );
  }

  if (window.location.pathname === '/admin') {
    return <AdminPage user={view.user} onLogout={() => void handleLogout()} />;
  }
  return children(view.user, () => void handleLogout());
}
