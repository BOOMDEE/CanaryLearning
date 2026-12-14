import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { announceLocalDataChange, LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events.ts';
import { isScopedLearningStorageEvent } from '../../shared/scoped-storage.ts';
import {
  BACKUP_SOURCE_KEYS,
  commitLocalBackupImport,
  LocalBackupChangedSincePreviewError,
  LocalBackupStorageError,
  LocalBackupValidationError,
  LocalBackupWriteError,
  MAX_LOCAL_BACKUP_SIZE_BYTES,
  parseLocalBackup,
  previewLocalBackupImport,
} from './backup.ts';
import type { LocalBackupImportPreview, LocalBackupRecordCounts } from './backup.ts';

type ImportFeedback = { kind: 'success' | 'error' | 'status'; message: string };
type ImportReview = { preview: LocalBackupImportPreview; fileName: string };
type CoreCountKey = 'tasks' | 'cards' | 'entries' | 'notes';

const RECORD_CATEGORIES: Array<{ key: CoreCountKey; label: string }> = [
  { key: 'tasks', label: 'Learning Hub · 学习任务' },
  { key: 'cards', label: 'Recall Studio · 回忆卡' },
  { key: 'entries', label: 'Mistake Book · 错题' },
  { key: 'notes', label: 'Knowledge Space · 笔记' },
];

function getFeedbackMessage(error: unknown): string {
  if (error instanceof LocalBackupValidationError) {
    switch (error.code) {
      case 'too-large':
        return '文件超过 5 MiB 上限。请选择较小的 CanaryLearning JSON 备份。';
      case 'invalid-json':
        return '文件不是有效的 JSON。没有修改本地数据；请重新下载应用生成的备份。';
      case 'not-backup':
        return '这不是可识别的 CanaryLearning 备份，或格式信息不完整。没有修改本地数据。';
      case 'unsupported-version':
        return '此备份版本暂不受支持。没有修改本地数据；请使用 schema v1 或 v2 备份。';
      case 'invalid-data':
        return '备份中的模块、记录字段、Podcast 段落或 ID 缺失、重复、多余或不符合格式。为避免丢失内容，已拒绝整个文件，未修改本地数据。';
    }
  }
  if (error instanceof LocalBackupStorageError && error.operation === 'current-data') {
    return '当前五个模块的数据有损坏或无法完整读取，无法安全生成预览；导入未开始，原数据未修改。';
  }
  if (error instanceof LocalBackupStorageError) {
    return '无法读取 CanaryLearning 的五个本地数据键；导入未开始，原数据未修改。请检查浏览器存储设置后重试。';
  }
  if (error instanceof LocalBackupChangedSincePreviewError) {
    return '预览后五个模块中的本地记录发生了变化。为避免覆盖新数据，请重新检查预览后再操作；本次没有写入。';
  }
  if (error instanceof LocalBackupWriteError) {
    return error.rollbackSucceeded
      ? '写入失败；已尽力逐键恢复操作前的五个本地数据键。localStorage 不提供多键原子事务，浏览器或进程中断仍可能留下部分写入。请检查存储空间后重试。'
      : '写入失败，且无法确认五个本地数据键已完整恢复。localStorage 不提供多键原子事务；请检查当前数据或重新下载备份，再尝试导入。';
  }
  return '无法读取所选文件或访问浏览器本地存储；没有确认导入。请重试。';
}

function snapshotsMatch(left: LocalBackupImportPreview, right: LocalBackupImportPreview): boolean {
  return BACKUP_SOURCE_KEYS.every((key) => left.snapshot.values[key] === right.snapshot.values[key]);
}

function clearFileInput(input: HTMLInputElement | null): void {
  if (input) input.value = '';
}

function describeCoreCounts(counts: LocalBackupRecordCounts): string {
  return RECORD_CATEGORIES.map(({ key, label }) => `${label} ${counts[key]} 条`).join('；');
}

function describePodcastCounts(counts: LocalBackupRecordCounts): string {
  return `脚本 ${counts.podcastProjects ?? 0} 个 · 段落 ${counts.podcastSegments ?? 0} 个`;
}

export function DataImport() {
  const [review, setReview] = useState<ImportReview | null>(null);
  const [feedback, setFeedback] = useState<ImportFeedback | null>(null);
  const [replaceArmed, setReplaceArmed] = useState(false);
  const [working, setWorking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const reviewRef = useRef<ImportReview | null>(null);

  useEffect(() => {
    reviewRef.current = review;
  }, [review]);

  useEffect(() => {
    function refreshPreview() {
      const currentReview = reviewRef.current;
      if (!currentReview) return;

      try {
        const nextPreview = previewLocalBackupImport(currentReview.preview.backup);
        if (!snapshotsMatch(currentReview.preview, nextPreview)) {
          const nextReview = { ...currentReview, preview: nextPreview };
          reviewRef.current = nextReview;
          setReview(nextReview);
          setReplaceArmed(false);
          setFeedback({
            kind: 'status',
            message: '五个模块中的本地记录在预览后有变化。数量已更新，请重新检查后再选择操作。',
          });
        }
      } catch (error) {
        reviewRef.current = null;
        setReview(null);
        setReplaceArmed(false);
        setFeedback({ kind: 'error', message: getFeedbackMessage(error) });
      }
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, BACKUP_SOURCE_KEYS)) return;
      refreshPreview();
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, refreshPreview);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, refreshPreview);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;

    setWorking(true);
    setReview(null);
    reviewRef.current = null;
    setReplaceArmed(false);
    setFeedback(null);

    if (file.size > MAX_LOCAL_BACKUP_SIZE_BYTES) {
      setFeedback({ kind: 'error', message: getFeedbackMessage(new LocalBackupValidationError('too-large')) });
      setWorking(false);
      return;
    }

    try {
      const backup = parseLocalBackup(await file.text());
      const preview = previewLocalBackupImport(backup);
      const nextReview = { preview, fileName: file.name };
      reviewRef.current = nextReview;
      setReview(nextReview);
      setFeedback({ kind: 'success', message: '文件校验通过。当前还没有修改任何本地数据。' });
    } catch (error) {
      setFeedback({ kind: 'error', message: getFeedbackMessage(error) });
    } finally {
      setWorking(false);
    }
  }

  function handleImport(mode: 'merge' | 'replace') {
    const currentReview = reviewRef.current;
    if (!currentReview || working) return;

    setWorking(true);
    try {
      commitLocalBackupImport(currentReview.preview, mode);
      announceLocalDataChange();
      reviewRef.current = null;
      setReview(null);
      setReplaceArmed(false);
      clearFileInput(inputRef.current);
      setFeedback({
        kind: 'success',
        message:
          mode === 'merge'
            ? '备份已合并。本地同 ID 记录优先保留，非冲突记录已补入；页面已刷新。'
            : currentReview.preview.backup.schemaVersion === 1
              ? 'schema v1 中的四类数据已替换；备份未包含 Podcast Studio，现有脚本和段落已保留且未清除。'
              : 'schema v2 的五类数据（含 Podcast Studio 脚本与段落）已按二次确认替换；页面已刷新。',
      });
    } catch (error) {
      if (error instanceof LocalBackupChangedSincePreviewError) {
        try {
          const refreshed = previewLocalBackupImport(currentReview.preview.backup);
          const nextReview = { ...currentReview, preview: refreshed };
          reviewRef.current = nextReview;
          setReview(nextReview);
        } catch {
          reviewRef.current = null;
          setReview(null);
        }
        setReplaceArmed(false);
      } else if (error instanceof LocalBackupWriteError && !error.rollbackSucceeded) {
        announceLocalDataChange();
        reviewRef.current = null;
        setReview(null);
        setReplaceArmed(false);
        clearFileInput(inputRef.current);
      }
      setFeedback({ kind: 'error', message: getFeedbackMessage(error) });
    } finally {
      setWorking(false);
    }
  }

  const preview = review?.preview;
  const isV1 = preview?.backup.schemaVersion === 1;

  return (
    <section className="data-import" id="local-data-restore" aria-labelledby="data-import-title">
      <div className="data-import-copy">
        <span className="section-kicker">本地恢复</span>
        <h2 id="data-import-title">导入本地学习数据</h2>
        <p>
          选择此应用生成的 schema v1 或 v2 JSON 备份。文件只在当前浏览器本机读取，不会上传；会先完整校验五个本地模块、显示备份与当前数量，确认前不会写入。最大文件大小为 5 MiB。
        </p>

        <div className="data-import-file-field">
          <label htmlFor="local-backup-file">选择 JSON 备份文件</label>
          <input
            ref={inputRef}
            id="local-backup-file"
            name="local-backup-file"
            type="file"
            accept=".json,application/json"
            aria-describedby="local-backup-file-help"
            disabled={working}
            onChange={handleFileChange}
          />
          <p id="local-backup-file-help">
            schema v1 不含 Podcast Studio；schema v2 包含脚本与段落。写入五个键时先校验并比较快照；localStorage 多键写入非原子，失败时会尽力回滚。
          </p>
        </div>

        {working && <p className="data-import-working" role="status">正在本地检查或写入备份…</p>}

        {review && (
          <div className="data-import-preview" aria-labelledby="data-import-preview-title">
            <h3 id="data-import-preview-title">导入预览 · schema v{review.preview.backup.schemaVersion}</h3>
            <p className="data-import-file-name">已检查：{review.fileName}</p>
            <ul className="data-import-counts">
              {RECORD_CATEGORIES.map(({ key, label }) => (
                <li key={key}>
                  <span>{label}</span>
                  <span>备份 {review.preview.backupCounts[key]} 条 · 当前本地 {review.preview.currentCounts[key]} 条</span>
                </li>
              ))}
              <li>
                <span>Podcast Studio · 脚本与段落</span>
                <span>
                  {review.preview.backupCounts.podcastProjects === null
                    ? `备份未包含（v1） · 当前本地 ${describePodcastCounts(review.preview.currentCounts)}`
                    : `备份 ${describePodcastCounts(review.preview.backupCounts)} · 当前本地 ${describePodcastCounts(review.preview.currentCounts)}`}
                </span>
              </li>
            </ul>

            {isV1 ? (
              <p className="data-import-merge-note" role="status">
                这是旧版 schema v1：备份文件没有 Podcast Studio 数据。无论选择合并或替换，现有脚本与段落都将保留；替换不会清除或改写 Podcast Studio。
              </p>
            ) : (
              <p className="data-import-merge-note" role="status">
                这是 schema v2：备份含 Podcast Studio 项目与段落。合并按 ID 去重；同 ID 项目保留本地标题与元数据，同 ID 段落保留本地内容，非冲突脚本或段落追加到本地。
              </p>
            )}
            <p className="data-import-merge-note">
              四类学习记录也按记录 ID 去重，遇到相同 ID 时保留当前本地记录；备份中的新记录追加到本地列表。
            </p>
            <div className="data-import-actions">
              <button
                className="button button-primary"
                type="button"
                disabled={working}
                onClick={() => handleImport('merge')}
              >
                合并导入（保留冲突项）
              </button>
              <button
                className="button button-secondary"
                type="button"
                disabled={working}
                onClick={() => {
                  setReplaceArmed(true);
                  setFeedback(null);
                }}
              >
                继续替换备份所含模块…
              </button>
            </div>

            {replaceArmed && (
              <div className="data-import-replace-confirm" role="alert" aria-labelledby="data-import-replace-title">
                <h3 id="data-import-replace-title">请再次确认替换</h3>
                {isV1 ? (
                  <p>
                    该 schema v1 备份未包含 Podcast Studio。确认后只替换备份中的四类学习记录；当前 Podcast Studio 的 {describePodcastCounts(review.preview.currentCounts)} 将原样保留，不会清除或改写。
                  </p>
                ) : (
                  <p>
                    该 schema v2 备份包含五类数据。确认后将替换当前五个模块，当前 Podcast Studio 的 {describePodcastCounts(review.preview.currentCounts)} 也将被备份中的脚本和段落替换。
                  </p>
                )}
                <ul className="data-import-replace-counts">
                  {RECORD_CATEGORIES.map(({ key, label }) => (
                    <li key={key}>{label}：将替换 {review.preview.currentCounts[key]} 条本地记录</li>
                  ))}
                  {!isV1 && (
                    <li>
                      Podcast Studio：将替换 {describePodcastCounts(review.preview.currentCounts)}
                    </li>
                  )}
                </ul>
                <p>
                  备份将写入：{describeCoreCounts(review.preview.backupCounts)}
                  {isV1 ? '；Podcast Studio 未包含，将保留现有值。' : `；Podcast Studio ${describePodcastCounts(review.preview.backupCounts)}。`}
                </p>
                <div className="data-import-actions">
                  <button
                    className="button button-secondary data-import-confirm-replace"
                    type="button"
                    disabled={working}
                    onClick={() => handleImport('replace')}
                  >
                    {isV1 ? '确认替换备份中的四类数据' : '确认替换五类数据（含 Podcast Studio）'}
                  </button>
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={working}
                    onClick={() => setReplaceArmed(false)}
                  >
                    取消，返回预览
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {feedback && (
          <p
            className={`data-import-feedback data-import-${feedback.kind}`}
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}
          >
            {feedback.message}
          </p>
        )}
      </div>
    </section>
  );
}
