import { useEffect, useState } from 'react';
import {
  createKnowledgeNote,
  deleteKnowledgeNote,
  filterKnowledgeNotes,
  type KnowledgeNote,
  type KnowledgeNoteFields,
  updateKnowledgeNote,
} from './model';
import { KnowledgeNoteForm } from './note-form';
import { KnowledgeNoteList } from './note-list';
import {
  KNOWLEDGE_NOTE_STORAGE_KEY,
  loadKnowledgeNotes,
  saveKnowledgeNotes,
} from './storage';
import { LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events.ts';
import { isScopedLearningStorageEvent } from '../../shared/scoped-storage.ts';

function collectTags(notes: KnowledgeNote[]): string[] {
  const tagsByKey = new Map<string, string>();
  for (const note of notes) {
    for (const tag of note.tags) {
      const key = tag.toLocaleLowerCase();
      if (!tagsByKey.has(key)) tagsByKey.set(key, tag);
    }
  }
  return [...tagsByKey.values()].sort((left, right) => left.localeCompare(right, 'zh-CN'));
}

function hasTag(notes: KnowledgeNote[], selectedTag: string): boolean {
  const normalizedTag = selectedTag.toLocaleLowerCase();
  return notes.some((note) => note.tags.some((tag) => tag.toLocaleLowerCase() === normalizedTag));
}

export function KnowledgeSpace() {
  const [initialState] = useState(() => loadKnowledgeNotes());
  const [notes, setNotes] = useState<KnowledgeNote[]>(initialState.notes);
  const [storageWarning, setStorageWarning] = useState(initialState.warning);
  const [editingNote, setEditingNote] = useState<KnowledgeNote | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    function refreshNotes(message: string) {
      const latestState = loadKnowledgeNotes();
      setNotes(latestState.notes);
      setStorageWarning(latestState.warning);
      setSelectedTag((currentTag) =>
        currentTag && hasTag(latestState.notes, currentTag) ? currentTag : '',
      );
      setEditingNote(null);
      setPendingDeleteId(null);
      setAnnouncement(message);
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, [KNOWLEDGE_NOTE_STORAGE_KEY])) return;
      refreshNotes('笔记已在其他标签页更新。');
    }

    function handleLocalDataChange() {
      refreshNotes('本地笔记已更新。');
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  function commitNotes(nextNotes: KnowledgeNote[], successMessage: string): boolean {
    if (storageWarning) {
      const message = '本次操作未保存；当前本地数据未能完整读取。请先恢复或修复数据后刷新重试。';
      setStorageWarning((currentWarning) =>
        currentWarning?.includes(message) ? currentWarning : `${currentWarning} ${message}`,
      );
      setAnnouncement('笔记未保存；本地数据未能完整读取。');
      return false;
    }

    try {
      saveKnowledgeNotes(nextNotes);
      setNotes(nextNotes);
      setStorageWarning(null);
      setSelectedTag((currentTag) =>
        currentTag && hasTag(nextNotes, currentTag) ? currentTag : '',
      );
      setAnnouncement(successMessage);
      return true;
    } catch {
      setStorageWarning('无法保存到此浏览器。请检查存储空间或浏览器设置；这次操作尚未保存。');
      setAnnouncement('笔记未保存。');
      return false;
    }
  }

  function handleSave(fields: KnowledgeNoteFields): boolean {
    if (editingNote) {
      const nextNotes = updateKnowledgeNote(notes, editingNote.id, fields);
      if (commitNotes(nextNotes, `已更新笔记：${fields.title}`)) {
        setEditingNote(null);
        setPendingDeleteId(null);
        return true;
      }
      return false;
    }
    const note = createKnowledgeNote(fields);
    if (commitNotes([...notes, note], `已保存笔记：${note.title}`)) return true;
    return false;
  }

  function handleDelete(noteId: string) {
    const note = notes.find((item) => item.id === noteId);
    if (!note) return;
    if (commitNotes(deleteKnowledgeNote(notes, noteId), `已删除笔记：${note.title}`)) {
      setPendingDeleteId(null);
      if (editingNote?.id === noteId) setEditingNote(null);
    }
  }

  const availableTags = collectTags(notes);
  const visibleNotes = filterKnowledgeNotes(notes, query, selectedTag).sort(
    (left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
  );
  const hasActiveFilter = query.trim().length > 0 || selectedTag.length > 0;

  return (
    <section id="knowledge-space" className="knowledge-section" aria-labelledby="knowledge-space-title">
      <div className="knowledge-section-heading">
        <div className="knowledge-heading-copy">
          <span className="section-kicker">整理知识 · 手动笔记</span>
          <h2 id="knowledge-space-title">Knowledge Space</h2>
          <p>把值得留下的内容记下来，用搜索和标签找到它。</p>
        </div>
      </div>
      <aside className="knowledge-disclosure" aria-label="笔记保存与功能范围说明">
        <strong>纯文本 · 本地保存</strong>
        <p>
          笔记仅保存在此浏览器的 localStorage；不包含云同步、附件、知识图谱、自动关联或 AI 总结/生成。
        </p>
      </aside>
      {storageWarning && (
        <p className="storage-warning knowledge-warning" role="alert">
          <span className="warning-symbol" aria-hidden="true">!</span>
          {storageWarning}
        </p>
      )}

      <div className="knowledge-layout">
        <section className="knowledge-library" aria-labelledby="knowledge-library-title">
          <div className="knowledge-library-heading">
            <div>
              <span className="section-kicker">你的内容</span>
              <h3 id="knowledge-library-title">笔记库</h3>
            </div>
            <p className="knowledge-count" aria-live="polite">
              {hasActiveFilter ? `显示 ${visibleNotes.length} / ${notes.length} 篇` : `${notes.length} 篇笔记`}
            </p>
          </div>

          <div className="knowledge-filters">
            <div className="knowledge-filter-control">
              <label htmlFor="knowledge-search">搜索标题、正文或标签</label>
              <input
                id="knowledge-search"
                name="knowledge-search"
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPendingDeleteId(null);
                }}
                placeholder="输入关键词"
                autoComplete="off"
              />
            </div>
            <div className="knowledge-filter-control">
              <label htmlFor="knowledge-tag-filter">按标签筛选</label>
              <select
                id="knowledge-tag-filter"
                name="knowledge-tag-filter"
                value={selectedTag}
                onChange={(event) => {
                  setSelectedTag(event.target.value);
                  setPendingDeleteId(null);
                }}
              >
                <option value="">全部标签</option>
                {availableTags.map((tag) => (
                  <option key={tag.toLocaleLowerCase()} value={tag}>{tag}</option>
                ))}
              </select>
            </div>
          </div>

          {notes.length === 0 ? (
            <div className="knowledge-empty-state">
              <h4>这里还没有笔记</h4>
              <p>从右侧手动写下一条纯文本笔记；保存后会留在此浏览器中。</p>
            </div>
          ) : visibleNotes.length === 0 ? (
            <div className="knowledge-empty-state" role="status">
              <h4>没有符合条件的笔记</h4>
              <p>试试其他关键词或标签。</p>
              <button
                className="button button-secondary knowledge-clear-filters"
                type="button"
                onClick={() => {
                  setQuery('');
                  setSelectedTag('');
                  setPendingDeleteId(null);
                }}
              >
                清除筛选
              </button>
            </div>
          ) : (
            <KnowledgeNoteList
              notes={visibleNotes}
              pendingDeleteId={pendingDeleteId}
              onEdit={(note) => {
                setEditingNote(note);
                setPendingDeleteId(null);
              }}
              onRequestDelete={(noteId) => setPendingDeleteId(noteId)}
              onConfirmDelete={handleDelete}
              onCancelDelete={() => setPendingDeleteId(null)}
            />
          )}
        </section>

        <aside className="knowledge-form-column" aria-label="手动编辑笔记">
          <KnowledgeNoteForm
            key={editingNote?.id ?? 'new-knowledge-note'}
            editingNote={editingNote}
            onSave={handleSave}
            onCancel={() => setEditingNote(null)}
          />
        </aside>
      </div>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </section>
  );
}
