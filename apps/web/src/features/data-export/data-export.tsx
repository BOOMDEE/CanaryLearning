import { useEffect, useState } from 'react';
import { LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events.ts';
import { isScopedLearningStorageEvent } from '../../shared/scoped-storage.ts';
import {
  BACKUP_SOURCE_KEYS,
  countLocalBackupRecords,
  createLocalBackup,
  downloadLocalBackup,
  LocalBackupReadError,
} from './backup.ts';

type ExportFeedback = { kind: 'success' | 'error'; message: string };

function readRecordCount(): number | null {
  try {
    return countLocalBackupRecords();
  } catch {
    return null;
  }
}

export function DataExport() {
  const [recordCount, setRecordCount] = useState<number | null>(readRecordCount);
  const [feedback, setFeedback] = useState<ExportFeedback | null>(null);

  useEffect(() => {
    function refreshRecordCount() {
      setRecordCount(readRecordCount());
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, BACKUP_SOURCE_KEYS)) return;
      refreshRecordCount();
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, refreshRecordCount);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, refreshRecordCount);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  function handleExport() {
    let backup;
    try {
      backup = createLocalBackup();
    } catch (error) {
      setFeedback({
        kind: 'error',
        message:
          error instanceof LocalBackupReadError
            ? '无法完整读取 CanaryLearning 的本地数据，未生成备份。请检查浏览器存储后重试。'
            : '无法准备本地数据备份，请检查浏览器存储后重试。',
      });
      setRecordCount(readRecordCount());
      return;
    }

    try {
      downloadLocalBackup(backup);
      const podcastSegments = backup.data.podcastStudio.projects.reduce(
        (total, project) => total + project.segments.length,
        0,
      );
      setRecordCount(
        backup.data.learningHub.tasks.length +
          backup.data.recallStudio.cards.length +
          backup.data.mistakeBook.entries.length +
          backup.data.knowledgeSpace.notes.length +
          backup.data.podcastStudio.projects.length +
          podcastSegments,
      );
      setFeedback({ kind: 'success', message: '已开始下载包含五类模块的 schema v2 JSON 备份。' });
    } catch {
      setFeedback({
        kind: 'error',
        message: '浏览器未能启动 JSON 下载，请检查下载设置后重试。',
      });
    }
  }

  return (
    <section className="data-export" id="local-data-backup" aria-labelledby="data-export-title">
      <div className="data-export-copy">
        <span className="section-kicker">数据自主</span>
        <h2 id="data-export-title">备份本地学习数据</h2>
        <p>
          新下载的 schema v2 JSON 包含学习任务、回忆卡与自评、错题、知识笔记，以及 Podcast
          Studio 脚本项目和段落。只读取 CanaryLearning 明确使用的五个本地数据键，不访问其他浏览器数据，也不会上传。
        </p>
        {recordCount === 0 && (
          <p className="data-export-empty">
            当前没有可导出的学习记录；仍可下载包含空列表和版本信息的有效备份。
          </p>
        )}
        {recordCount !== null && recordCount > 0 && (
          <p className="data-export-count">当前将备份 {recordCount} 条本地记录。</p>
        )}
        {recordCount === null && (
          <p className="data-export-error" role="alert">
            暂时无法读取完整的本地数据；仍可重试导出，错误会明确提示。
          </p>
        )}
        {feedback && (
          <p
            className={feedback.kind === 'error' ? 'data-export-error' : 'data-export-success'}
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}
          >
            {feedback.message}
          </p>
        )}
      </div>
      <button
        className="button button-secondary data-export-button"
        type="button"
        aria-label="下载 CanaryLearning 本地学习数据 JSON 备份"
        onClick={handleExport}
      >
        下载 JSON 备份
      </button>
    </section>
  );
}
