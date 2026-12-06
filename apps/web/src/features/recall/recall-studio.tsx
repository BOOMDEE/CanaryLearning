import { useEffect, useState } from 'react';
import { RecallCardForm } from './card-form';
import { RecallAiGenerator } from './ai-generator';
import {
  createRecallCard,
  deleteRecallCard,
  setRecallCardStatus,
  updateRecallCard,
  type RecallCard,
  type RecallAiDraft,
  type RecallStatus,
} from './model';
import { PracticeSession } from './practice-session';
import { loadRecallCards, RECALL_STORAGE_KEY, saveRecallCards } from './storage';
import { recordAnchorId } from '../../shared/record-anchor-id';
import { LOCAL_DATA_CHANGED_EVENT } from '../../shared/local-data-events.ts';
import { isScopedLearningStorageEvent } from '../../shared/scoped-storage.ts';

interface RecallStudioProps {
  expectedGithubId: string;
}

export function RecallStudio({ expectedGithubId }: RecallStudioProps) {
  const [initialState] = useState(() => loadRecallCards());
  const [cards, setCards] = useState<RecallCard[]>(initialState.cards);
  const [storageWarning, setStorageWarning] = useState(initialState.warning);
  const [editingCard, setEditingCard] = useState<RecallCard | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [practiceActive, setPracticeActive] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    function refreshCards(message: string) {
      const latestState = loadRecallCards();
      setCards(latestState.cards);
      setStorageWarning(latestState.warning);
      setEditingCard(null);
      setPendingDeleteId(null);
      setAnnouncement(message);
    }

    function handleStorageChange(event: StorageEvent) {
      if (!isScopedLearningStorageEvent(event.key, [RECALL_STORAGE_KEY])) return;
      refreshCards('问答卡已在其他标签页更新。');
    }

    function handleLocalDataChange() {
      refreshCards('本地问答卡已更新。');
    }

    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, handleLocalDataChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  function commitCards(nextCards: RecallCard[], successMessage: string): boolean {
    if (storageWarning) {
      const message = '本次操作未保存；当前本地数据未能完整读取。请先恢复或修复数据后刷新重试。';
      setStorageWarning((currentWarning) =>
        currentWarning?.includes(message) ? currentWarning : `${currentWarning} ${message}`,
      );
      setAnnouncement('问答卡未保存；本地数据未能完整读取。');
      return false;
    }

    try {
      saveRecallCards(nextCards);
      setCards(nextCards);
      setStorageWarning(null);
      setAnnouncement(successMessage);
      return true;
    } catch {
      setStorageWarning('无法保存到此浏览器。请检查存储空间或浏览器设置；这次操作尚未保存。');
      setAnnouncement('问答卡未保存。');
      return false;
    }
  }

  function handleSave(question: string, answer: string): boolean {
    if (editingCard) {
      const nextCards = updateRecallCard(cards, editingCard.id, question, answer);
      if (commitCards(nextCards, `已更新问答卡：${question}`)) {
        setEditingCard(null);
        return true;
      }
      return false;
    }

    const card = createRecallCard(question, answer);
    if (commitCards([...cards, card], `已添加问答卡：${card.question}`)) {
      return true;
    }
    return false;
  }

  function handleAddGenerated(drafts: RecallAiDraft[]): boolean {
    const generatedCards = drafts.map((draft) =>
      createRecallCard(
        draft.question,
        `AI 草稿参考答案（请核对）：${draft.answer}\n\n原文依据：「${draft.evidence}」`,
      ),
    );
    return commitCards(
      [...cards, ...generatedCards],
      `已添加 ${generatedCards.length} 张 AI 草稿；练习前请继续核对，也可以逐张编辑。`,
    );
  }

  function handleDelete(cardId: string) {
    const card = cards.find((item) => item.id === cardId);
    if (!card) return;

    if (commitCards(deleteRecallCard(cards, cardId), `已删除问答卡：${card.question}`)) {
      setPendingDeleteId(null);
      if (editingCard?.id === cardId) setEditingCard(null);
    }
  }

  function handleMark(cardId: string, status: RecallStatus): boolean {
    const card = cards.find((item) => item.id === cardId);
    if (!card) return false;

    const label = status === 'mastered' ? '已掌握' : '再练一次';
    return commitCards(
      setRecallCardStatus(cards, cardId, status),
      `已将“${card.question}”标记为${label}。`,
    );
  }

  const againCount = cards.filter((card) => card.status === 'again').length;
  const masteredCount = cards.length - againCount;

  return (
    <section id="recall-studio" className="recall-section" aria-labelledby="recall-title">
      <div className="recall-section-heading">
        <div className="recall-heading-copy">
          <span className="section-kicker">主动回忆 · 手动卡片与 AI 草稿</span>
          <h2 id="recall-title">Recall Studio</h2>
          <p>从自己的学习材料生成可核对的题目，或手动写卡片；先回忆，再核对自己的理解。</p>
        </div>
        <div className="recall-heading-actions">
          <p className="recall-count" aria-live="polite">
            {cards.length} 张卡片 · {againCount} 张再练 · {masteredCount} 张已掌握
          </p>
          <button
            className="button button-primary recall-start"
            type="button"
            disabled={cards.length === 0}
            onClick={() => {
              setEditingCard(null);
              setPendingDeleteId(null);
              setPracticeActive(true);
            }}
            aria-describedby={cards.length === 0 ? 'recall-start-hint' : undefined}
          >
            开始练习
          </button>
          {cards.length === 0 && (
            <p id="recall-start-hint" className="field-hint recall-start-hint">
              添加至少一张卡片后即可开始。
            </p>
          )}
        </div>
      </div>

      <aside className="recall-disclosure" aria-label="Recall Studio 功能说明">
        <strong>数据与保存范围</strong>
        <p>
          问题、答案和自评保存在此浏览器；AI 输入只在你主动请求时发送，草稿只有经你选择后才会保存为问答卡。
        </p>
      </aside>

      {storageWarning && (
        <p className="storage-warning recall-warning" role="alert">
          <span className="warning-symbol" aria-hidden="true">!</span>
          {storageWarning}
        </p>
      )}

      {practiceActive ? (
        <PracticeSession
          key="practice-session"
          cards={cards}
          onMark={handleMark}
          onExit={() => setPracticeActive(false)}
        />
      ) : (
        <div className="recall-layout">
          <section className="recall-library" aria-labelledby="recall-library-title">
            <div className="recall-library-heading">
              <div>
                <span className="section-kicker">你的内容</span>
                <h3 id="recall-library-title">问答卡</h3>
              </div>
            </div>

            {cards.length === 0 ? (
              <div className="recall-empty-state">
                <h4>这里还没有问答卡</h4>
                <p>可先生成并核对 AI 草稿，也可在右侧（窄屏时在下方）手动填写问题和参考答案。</p>
              </div>
            ) : (
              <ul className="recall-card-list">
                {cards.map((card) => (
                  <li
                    id={recordAnchorId('recall', card.id)}
                    className="recall-card-row"
                    key={card.id}
                    tabIndex={-1}
                  >
                    <article className="recall-card-copy">
                      <h4>{card.question}</h4>
                      <p className={`recall-status${card.status === 'mastered' ? ' is-mastered' : ''}`}>
                        {card.status === 'mastered' ? '已掌握' : '再练一次'}
                      </p>
                    </article>
                    <div className="recall-card-actions">
                      <button
                        className="button button-tertiary"
                        type="button"
                        onClick={() => {
                          setEditingCard(card);
                          setPendingDeleteId(null);
                        }}
                        aria-label={`编辑问题：${card.question}`}
                      >
                        编辑
                      </button>
                      {pendingDeleteId === card.id ? (
                        <>
                          <button
                            className="button button-danger"
                            type="button"
                            onClick={() => handleDelete(card.id)}
                            aria-label={`确认删除：${card.question}`}
                          >
                            确认删除
                          </button>
                          <button
                            className="button button-tertiary"
                            type="button"
                            onClick={() => setPendingDeleteId(null)}
                          >
                            取消
                          </button>
                        </>
                      ) : (
                        <button
                          className="button button-tertiary"
                          type="button"
                          onClick={() => setPendingDeleteId(card.id)}
                          aria-label={`删除问题：${card.question}`}
                        >
                          删除
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <aside className="recall-composer-column" aria-label="AI 生成与手动编辑问答卡">
            <RecallAiGenerator
              expectedGithubId={expectedGithubId}
              disabled={Boolean(storageWarning)}
              onAddSelected={handleAddGenerated}
            />
            <RecallCardForm
              key={editingCard?.id ?? 'new-recall-card'}
              editingCard={editingCard}
              onSave={handleSave}
              onCancel={() => setEditingCard(null)}
            />
          </aside>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </section>
  );
}
