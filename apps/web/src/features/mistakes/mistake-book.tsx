import { useEffect, useState } from 'react';
import {
  createMistakeEntry,
  deleteMistakeEntry,
  setMistakeStatus,
  updateMistakeEntry,
  type MistakeEntry,
  type MistakeFields,
  type MistakeStatus,
} from './model';
import { MistakeForm } from './mistake-form';
import { MistakeList } from './mistake-list';
import { loadMistakes, MISTAKE_STORAGE_KEY, saveMistakes } from './storage';
import { LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events.ts';
import { isScopedLearningStorageEvent } from '../../shared/scoped-storage.ts';

export function MistakeBook() {
  const [initialState] = useState(() => loadMistakes());
  const [entries, setEntries] = useState<MistakeEntry[]>(initialState.entries);
  const [storageWarning, setStorageWarning] = useState(initialState.warning);
  const [editingEntry, setEditingEntry] = useState<MistakeEntry | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    function refreshMistakes(message: string) {
      const latestState = loadMistakes();
      setEntries(latestState.entries);
      setStorageWarning(latestState.warning);
      setEditingEntry(null);
      setPendingDeleteId(null);
      setAnnouncement(message);
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, [MISTAKE_STORAGE_KEY])) return;
      refreshMistakes('错题记录已在其他标签页更新。');
    }

    function handleLocalDataChange() {
      refreshMistakes('本地错题记录已更新。');
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  function commitMistakes(nextEntries: MistakeEntry[], successMessage: string): boolean {
    if (storageWarning) {
      const message = '本次操作未保存；当前本地数据未能完整读取。请先恢复或修复数据后刷新重试。';
      setStorageWarning((currentWarning) =>
        currentWarning?.includes(message) ? currentWarning : `${currentWarning} ${message}`,
      );
      setAnnouncement('错题记录未保存；本地数据未能完整读取。');
      return false;
    }

    try {
      saveMistakes(nextEntries);
      setEntries(nextEntries);
      setStorageWarning(null);
      setAnnouncement(successMessage);
      return true;
    } catch {
      setStorageWarning('无法保存到此浏览器。请检查存储空间或浏览器设置；这次操作尚未保存。');
      setAnnouncement('错题记录未保存。');
      return false;
    }
  }

  function handleSave(fields: MistakeFields): boolean {
    if (editingEntry) {
      const nextEntries = updateMistakeEntry(entries, editingEntry.id, fields);
      if (commitMistakes(nextEntries, `已更新错题：${fields.question}`)) {
        setEditingEntry(null);
        return true;
      }
      return false;
    }

    const entry = createMistakeEntry(fields);
    return commitMistakes([...entries, entry], `已添加错题：${entry.question}`);
  }

  function handleSetStatus(entryId: string, status: MistakeStatus) {
    const entry = entries.find((item) => item.id === entryId);
    if (!entry) return;

    const label = status === 'reviewed' ? '已复习' : '待复习';
    commitMistakes(
      setMistakeStatus(entries, entryId, status),
      `已将错题“${entry.question}”标记为${label}。`,
    );
  }

  function handleDelete(entryId: string) {
    const entry = entries.find((item) => item.id === entryId);
    if (!entry) return;

    if (commitMistakes(deleteMistakeEntry(entries, entryId), `已删除错题：${entry.question}`)) {
      setPendingDeleteId(null);
      if (editingEntry?.id === entryId) setEditingEntry(null);
    }
  }

  return (
    <section id="mistake-book" className="mistake-section" aria-labelledby="mistake-book-title">
      <div className="mistake-section-heading">
        <div className="mistake-heading-copy">
          <span className="section-kicker">复盘错误 · 手动记录</span>
          <h2 id="mistake-book-title">Mistake Book · 错题本</h2>
          <p>把题目、当时的作答和你确认的答案放在一起，按自己的节奏回看。</p>
        </div>
      </div>

      <aside className="mistake-disclosure" aria-label="错题本保存与录入说明">
        <strong>本地保存 · 手动录入</strong>
        <p>
          错题只保存在此浏览器的 localStorage，不会发送给 AI 或同步到其他设备；错误原因由你自己选择，不是系统诊断。
        </p>
      </aside>

      {storageWarning && (
        <p className="storage-warning mistake-warning" role="alert">
          <span className="warning-symbol" aria-hidden="true">!</span>
          {storageWarning}
        </p>
      )}

      <div className="mistake-layout">
        <MistakeList
          entries={entries}
          pendingDeleteId={pendingDeleteId}
          onSetStatus={handleSetStatus}
          onEdit={(entry) => {
            setEditingEntry(entry);
            setPendingDeleteId(null);
          }}
          onRequestDelete={(entryId) => setPendingDeleteId(entryId)}
          onConfirmDelete={handleDelete}
          onCancelDelete={() => setPendingDeleteId(null)}
        />

        <aside className="mistake-composer-column" aria-label="手动记录错题">
          <MistakeForm
            key={editingEntry?.id ?? 'new-mistake'}
            editingEntry={editingEntry}
            onSave={handleSave}
            onCancel={() => setEditingEntry(null)}
          />
        </aside>
      </div>

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </section>
  );
}
