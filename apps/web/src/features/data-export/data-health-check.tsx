import { useEffect, useState } from 'react';
import { LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events.ts';
import { BACKUP_SOURCE_KEYS } from './backup.ts';
import { isScopedLearningStorageEvent } from '../../shared/scoped-storage.ts';
import {
  createLocalDataDiagnosticBackup,
  downloadLocalDataDiagnosticBackup,
  inspectLocalDataHealth,
  LocalDataDiagnosticError,
} from './data-health.ts';
import type { LocalDataHealthEntry, LocalDataHealthStatus } from './data-health.ts';

type HealthFeedback = { kind: 'success' | 'error' | 'status'; message: string };

function isDiagnosticAvailable(status: LocalDataHealthStatus): boolean {
  return status === 'warning' || status === 'invalid-json' || status === 'invalid-shape';
}

function describeStatus(entry: LocalDataHealthEntry): string {
  switch (entry.status) {
    case 'empty':
      return '空 · 尚无本地数据';
    case 'valid':
      if (entry.storageKey === 'canarylearning.podcast-studio.projects.v1') {
        return `有效 · ${entry.recordCount ?? 0} 个脚本项目、${entry.segmentCount ?? 0} 个段落`;
      }
      return `有效 · ${entry.recordCount ?? 0} 条记录`;
    case 'warning':
      return `存在读取警告 · 仅识别到 ${entry.recordCount ?? 0} 条记录，原始值可能还含无法识别的数据`;
    case 'invalid-json':
      return '值无法解析 · 不是有效 JSON';
    case 'invalid-shape':
      return '格式警告 · JSON 可解析，但不是模块记录列表';
    case 'unreadable':
      return '读取警告 · 浏览器当前无法读取此键';
  }
}

function describeStatusClass(status: LocalDataHealthStatus): string {
  if (status === 'empty' || status === 'valid') return 'data-health-status is-healthy';
  if (status === 'unreadable') return 'data-health-status is-unreadable';
  return 'data-health-status is-warning';
}

export function DataHealthCheck() {
  const [entries, setEntries] = useState<LocalDataHealthEntry[]>(() => inspectLocalDataHealth());
  const [feedback, setFeedback] = useState<HealthFeedback | null>(null);

  useEffect(() => {
    function refresh() {
      setEntries(inspectLocalDataHealth());
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, BACKUP_SOURCE_KEYS)) return;
      refresh();
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, refresh);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  function handleRefresh() {
    setEntries(inspectLocalDataHealth());
    setFeedback({ kind: 'status', message: '已重新检查五个 CanaryLearning 本地数据键；未写入或修复数据。' });
  }

  function handleDiagnosticDownload(storageKey: LocalDataHealthEntry['storageKey']) {
    try {
      const backup = createLocalDataDiagnosticBackup(storageKey);
      downloadLocalDataDiagnosticBackup(backup);
      setFeedback({
        kind: 'success',
        message: '已请求下载该键的原始诊断快照。此操作只生成本地文件，不会修改或修复页面中的数据。',
      });
    } catch (error) {
      setEntries(inspectLocalDataHealth());
      if (error instanceof LocalDataDiagnosticError && error.code === 'no-diagnostic-needed') {
        setFeedback({
          kind: 'status',
          message: '该键当前已无读取警告，因此没有生成诊断备份；页面状态已重新检查。',
        });
        return;
      }
      setFeedback({
        kind: 'error',
        message: '无法重新读取该键或启动本地下载；没有生成诊断备份，也没有修改数据。',
      });
    }
  }

  return (
    <section className="data-health" id="local-data-health" aria-labelledby="data-health-title">
      <div className="data-health-heading">
        <div className="data-health-copy">
          <span className="section-kicker">只读检查</span>
          <h2 id="data-health-title">本地数据健康检查</h2>
          <p>
            只检查下列五个 CanaryLearning 数据键，不扫描其他浏览器数据。检查不会写入、删除、覆盖或上传任何数据。
          </p>
        </div>
        <button className="button button-secondary data-health-refresh" type="button" onClick={handleRefresh}>
          重新检查
        </button>
      </div>

      <ul className="data-health-list" aria-label="五个本地数据键的健康状态">
        {entries.map((entry) => (
          <li className="data-health-row" key={entry.storageKey}>
            <div className="data-health-module">
              <h3>{entry.moduleName}</h3>
              <code>{entry.storageKey}</code>
            </div>
            <p className={describeStatusClass(entry.status)}>{describeStatus(entry)}</p>
            {isDiagnosticAvailable(entry.status) ? (
              <button
                className="button button-tertiary data-health-export"
                type="button"
                onClick={() => handleDiagnosticDownload(entry.storageKey)}
                aria-label={`下载${entry.moduleName}的原始诊断备份`}
              >
                下载此键原始快照
              </button>
            ) : (
              <span className="data-health-no-export">
                {entry.status === 'unreadable' ? '无法读取原始值' : '无需诊断导出'}
              </span>
            )}
          </li>
        ))}
      </ul>

      <p className="data-health-privacy">
        故障诊断备份会包含所选键的完整原始字符串，可能含有题目、答案或笔记等学习内容。文件仅在本机生成并下载，不会上传；请妥善保管。它供人工诊断与恢复参考，不会自动修复，也不能据此宣称数据已恢复。
      </p>

      {feedback && (
        <p
          className={`data-health-feedback data-health-${feedback.kind}`}
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          aria-live={feedback.kind === 'error' ? 'assertive' : 'polite'}
        >
          {feedback.message}
        </p>
      )}
    </section>
  );
}
