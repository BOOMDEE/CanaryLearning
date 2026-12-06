import { useEffect, useRef, useState } from 'react';
import {
  BACKUP_SOURCE_KEYS,
  commitLocalBackupImport,
  createLocalBackup,
  downloadLocalBackup,
  parseLocalBackup,
  previewLocalBackupImport,
  type LocalBackupV2,
} from '../data-export/backup';
import { announceLocalDataChange, LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events';
import {
  createLearningStorageForAccount,
  isScopedLearningStorageEvent,
} from '../../shared/scoped-storage';
import {
  ApiRequestError,
  getCloudSnapshot,
  putCloudSnapshot,
  type CloudSnapshotResponse,
} from './auth-api';

interface CloudSyncPanelProps {
  userId: string;
}

type PanelState =
  | { kind: 'checking' }
  | { kind: 'syncing' }
  | { kind: 'synced'; revision: number; updatedAt: string | null }
  | { kind: 'conflict'; cloud: CloudSnapshotResponse; local: LocalBackupV2; localCount: number }
  | { kind: 'error'; message: string };

function countBackupRecords(backup: LocalBackupV2): number {
  const data = backup.data;
  return (
    data.learningHub.tasks.length +
    data.recallStudio.cards.length +
    data.mistakeBook.entries.length +
    data.knowledgeSpace.notes.length +
    data.podcastStudio.projects.length +
    data.podcastStudio.projects.reduce((total, project) => total + project.segments.length, 0)
  );
}

function validatedCloudSnapshot(value: CloudSnapshotResponse): CloudSnapshotResponse {
  if (value.snapshot === null) return value;
  const parsed = parseLocalBackup(JSON.stringify(value.snapshot));
  if (parsed.schemaVersion !== 2) throw new Error('云端快照版本不受支持。');
  return { ...value, snapshot: parsed };
}

function asV2Backup(storage: Storage): LocalBackupV2 {
  const parsed = parseLocalBackup(JSON.stringify(createLocalBackup(storage)));
  if (parsed.schemaVersion !== 2) throw new Error('本地备份版本不受支持。');
  return parsed;
}

function sameBackupData(left: LocalBackupV2, right: LocalBackupV2): boolean {
  return JSON.stringify(left.data) === JSON.stringify(right.data);
}

function formatTimestamp(value: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function readError(error: unknown): string {
  if (error instanceof ApiRequestError && error.status === 401) {
    return '登录状态已失效，请重新登录后再同步。';
  }
  if (error instanceof Error && error.message.includes('could not be read')) {
    return '浏览器中的学习数据未能完整读取，已暂停同步以免覆盖无法识别的数据。';
  }
  if (error instanceof Error && error.message) return error.message;
  return '云端同步失败；本次更改仍保留在此浏览器中。';
}

export function CloudSyncPanel({ userId }: CloudSyncPanelProps) {
  const [state, setState] = useState<PanelState>({ kind: 'checking' });
  const stateRef = useRef(state);
  stateRef.current = state;
  const bootstrapRef = useRef<(() => void) | null>(null);
  const conflictChoiceRef = useRef<((choice: 'local' | 'cloud') => void) | null>(null);
  const exportLocalRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const accountStorage = createLearningStorageForAccount(userId);
    let disposed = false;
    let active = false;
    let syncing = false;
    let bootstrapping = false;
    let conflictActionInFlight = false;
    let queued = false;
    let changedDuringBootstrap = false;
    let suppressNextLocalEvent = false;
    let revision = 0;

    const updateState = (next: PanelState) => {
      if (!disposed) setState(next);
    };

    const localBackup = (): LocalBackupV2 => asV2Backup(accountStorage);

    const fetchCloud = async (): Promise<CloudSnapshotResponse> =>
      validatedCloudSnapshot(await getCloudSnapshot(userId));

    const showConflict = async () => {
      active = false;
      const cloud = await fetchCloud();
      if (disposed) return;
      const local = localBackup();
      if (cloud.snapshot && sameBackupData(local, cloud.snapshot)) {
        activate(cloud.revision, cloud.updatedAt);
        return;
      }
      updateState({ kind: 'conflict', cloud, local, localCount: countBackupRecords(local) });
    };

    const activate = (nextRevision: number, updatedAt: string | null) => {
      revision = nextRevision;
      active = true;
      updateState({ kind: 'synced', revision, updatedAt });
      if (changedDuringBootstrap) {
        changedDuringBootstrap = false;
        queued = true;
        void pushLatest();
      }
    };

    const pushLatest = async () => {
      queued = true;
      if (!active || syncing || disposed) return;
      syncing = true;
      while (queued && active && !disposed) {
        queued = false;
        updateState({ kind: 'syncing' });
        try {
          const saved = await putCloudSnapshot(localBackup(), revision, userId);
          revision = saved.revision;
          updateState({ kind: 'synced', revision, updatedAt: saved.updatedAt });
        } catch (error) {
          if (error instanceof ApiRequestError && error.status === 409) {
            try {
              await showConflict();
            } catch (conflictError) {
              active = false;
              updateState({ kind: 'error', message: readError(conflictError) });
            }
          } else {
            active = false;
            updateState({ kind: 'error', message: readError(error) });
          }
          queued = false;
        }
      }
      syncing = false;
    };

    const bootstrap = async () => {
      if (disposed || bootstrapping) return;
      bootstrapping = true;
      active = false;
      updateState({ kind: 'checking' });
      try {
        const cloud = await fetchCloud();
        if (disposed) return;
        const local = localBackup();

        if (!cloud.snapshot) {
          const saved = await putCloudSnapshot(local, cloud.revision, userId);
          if (disposed) return;
          const localAfterUpload = localBackup();
          if (!sameBackupData(local, localAfterUpload)) {
            await showConflict();
            return;
          }
          activate(saved.revision, saved.updatedAt);
          return;
        }

        const cloudBackup = cloud.snapshot;
        const localCount = countBackupRecords(local);
        if (localCount === 0) {
          const immediatelyBeforeRestore = localBackup();
          if (countBackupRecords(immediatelyBeforeRestore) === 0) {
            const preview = previewLocalBackupImport(cloudBackup, accountStorage);
            suppressNextLocalEvent = true;
            try {
              commitLocalBackupImport(preview, 'replace', accountStorage);
              announceLocalDataChange();
            } catch (error) {
              suppressNextLocalEvent = false;
              throw error;
            }
            await showConflict();
            return;
          }
          updateState({
            kind: 'conflict',
            cloud,
            local: immediatelyBeforeRestore,
            localCount: countBackupRecords(immediatelyBeforeRestore),
          });
          return;
        }

        if (sameBackupData(local, cloudBackup)) {
          activate(cloud.revision, cloud.updatedAt);
          return;
        }

        updateState({ kind: 'conflict', cloud, local, localCount });
      } catch (error) {
        active = false;
        if (error instanceof ApiRequestError && error.status === 409) {
          try {
            await showConflict();
          } catch (conflictError) {
            updateState({ kind: 'error', message: readError(conflictError) });
          }
        } else {
          updateState({ kind: 'error', message: readError(error) });
        }
      } finally {
        bootstrapping = false;
      }
    };

    const handleLocalChange = () => {
      if (suppressNextLocalEvent) {
        suppressNextLocalEvent = false;
        return;
      }
      if (!active) {
        changedDuringBootstrap = true;
        return;
      }
      void pushLatest();
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === null) {
        void bootstrap();
        return;
      }
      if (isScopedLearningStorageEvent(event.key, BACKUP_SOURCE_KEYS, userId)) handleLocalChange();
    };

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalChange);
    window.addEventListener('storage', handleStorageChange);
    const bootstrapAction = () => void bootstrap();
    bootstrapRef.current = bootstrapAction;

    const chooseConflict = async (choice: 'local' | 'cloud') => {
      const currentState = stateRef.current;
      if (currentState.kind !== 'conflict' || conflictActionInFlight) return;
      conflictActionInFlight = true;
      active = false;
      updateState({ kind: 'syncing' });
      try {
        const latestCloud = await fetchCloud();
        if (disposed) return;
        const latestLocal = localBackup();
        if (latestCloud.revision !== currentState.cloud.revision) {
          if (latestCloud.snapshot && sameBackupData(latestLocal, latestCloud.snapshot)) {
            activate(latestCloud.revision, latestCloud.updatedAt);
          } else {
            updateState({
              kind: 'conflict',
              cloud: latestCloud,
              local: latestLocal,
              localCount: countBackupRecords(latestLocal),
            });
          }
          return;
        }

        if (choice === 'local') {
          const saved = await putCloudSnapshot(latestLocal, latestCloud.revision, userId);
          activate(saved.revision, saved.updatedAt);
          return;
        }
        if (!latestCloud.snapshot) {
          updateState({ kind: 'error', message: '当前没有可恢复的云端快照；本机资料未更改。请重新检查同步状态。' });
          return;
        }
        const preview = previewLocalBackupImport(latestCloud.snapshot, accountStorage);
        suppressNextLocalEvent = true;
        try {
          commitLocalBackupImport(preview, 'replace', accountStorage);
          announceLocalDataChange();
        } catch (error) {
          suppressNextLocalEvent = false;
          throw error;
        }
        await showConflict();
      } catch (error) {
        if (error instanceof ApiRequestError && error.status === 409) {
          try {
            await showConflict();
          } catch (conflictError) {
            updateState({ kind: 'error', message: readError(conflictError) });
          }
          return;
        }
        updateState({ kind: 'error', message: readError(error) });
      } finally {
        conflictActionInFlight = false;
      }
    };
    conflictChoiceRef.current = (choice) => void chooseConflict(choice);
    exportLocalRef.current = () => {
      try {
        downloadLocalBackup(localBackup());
      } catch (error) {
        updateState({ kind: 'error', message: readError(error) });
      }
    };

    void bootstrap();
    return () => {
      disposed = true;
      active = false;
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalChange);
      window.removeEventListener('storage', handleStorageChange);
      bootstrapRef.current = null;
      conflictChoiceRef.current = null;
      exportLocalRef.current = null;
    };
  }, [userId]);

  const conflict = state.kind === 'conflict' ? state : null;
  const cloudCount = conflict?.cloud.snapshot ? countBackupRecords(conflict.cloud.snapshot) : 0;

  return (
    <section className="cloud-sync-panel" aria-labelledby="cloud-sync-title">
      <div className="cloud-sync-heading">
        <span className="cloud-sync-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M7.1 18.1h10.4a3.4 3.4 0 0 0 .4-6.8 5.8 5.8 0 0 0-11.2-1.1 4 4 0 0 0 .4 7.9Z" />
            <path d="M8.7 14.2 12 11l3.3 3.2M12 11v7" />
          </svg>
        </span>
        <div>
          <h2 id="cloud-sync-title">账号云端同步</h2>
          <p>学习资料保留在此浏览器，并在同步启用后加密传输到账号私有的 R2 快照。</p>
        </div>
      </div>

      <div className="cloud-sync-status" aria-live="polite" aria-atomic="true">
        {state.kind === 'checking' && <p>正在核对本机与云端版本；不会静默覆盖两边的数据。</p>}
        {state.kind === 'syncing' && <p>正在保存云端快照……本地数据仍可继续使用。</p>}
        {state.kind === 'synced' && (
          <p>
            同步已启用 · 版本 {state.revision}
            {state.updatedAt ? ` · 最近保存 ${formatTimestamp(state.updatedAt)}` : ''}
          </p>
        )}
        {state.kind === 'error' && (
          <div className="cloud-sync-message" role="alert">
            <p>{state.message}</p>
            <button className="button button-secondary" type="button" onClick={() => bootstrapRef.current?.()}>
              重新检查同步
            </button>
          </div>
        )}
        {conflict && (
          <div className="cloud-sync-conflict" role="alert">
            <p>
              检测到本机与云端内容不同，自动同步已暂停。当前浏览器约 {conflict.localCount} 条记录，
              云端快照约 {cloudCount} 条记录；请选择保留哪一边。
            </p>
            <div className="cloud-sync-actions">
              <button
                className="button button-primary"
                type="button"
                onClick={() => conflictChoiceRef.current?.('local')}
              >
                用此浏览器覆盖云端
              </button>
              {conflict.cloud.snapshot && (
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => conflictChoiceRef.current?.('cloud')}
                >
                  用云端快照替换此浏览器
                </button>
              )}
              <button
                className="button button-tertiary"
                type="button"
                onClick={() => exportLocalRef.current?.()}
              >
                先下载本地 JSON 备份
              </button>
            </div>
            <p className="cloud-sync-caution">
              选择云端会替换本浏览器的五类学习数据；选择本机则会让新快照成为云端当前版本。覆盖前可先下载备份。
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
