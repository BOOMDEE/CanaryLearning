import { useState } from 'react';
import type { RecallCard, RecallStatus } from './model';

interface PracticeSessionProps {
  cards: RecallCard[];
  onMark: (cardId: string, status: RecallStatus) => boolean;
  onExit: () => void;
}

export function PracticeSession({ cards, onMark, onExit }: PracticeSessionProps) {
  const [sessionIds, setSessionIds] = useState(() => cards.map((card) => card.id));
  const [cursor, setCursor] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [reflection, setReflection] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const cardById = new Map(cards.map((card) => [card.id, card]));
  const available = sessionIds.reduce<Array<{ index: number; card: RecallCard }>>(
    (items, id, index) => {
      const card = cardById.get(id);
      if (card) items.push({ index, card });
      return items;
    },
    [],
  );
  const current = available.find((item) => item.index >= cursor);
  const currentPosition = current
    ? available.findIndex((item) => item.index === current.index) + 1
    : available.length;

  function handleMark(status: RecallStatus) {
    if (!current || !onMark(current.card.id, status)) return;

    const label = status === 'mastered' ? '已掌握' : '再练一次';
    setAnnouncement(`已标记为${label}。`);
    setCursor(current.index + 1);
    setRevealed(false);
    setReflection('');
  }

  function restartSession() {
    setSessionIds(cards.map((card) => card.id));
    setCursor(0);
    setRevealed(false);
    setReflection('');
    setAnnouncement('已开始新一轮练习。');
  }

  return (
    <section className="practice-panel" aria-labelledby="practice-title">
      <div className="practice-heading">
        <div>
          <span className="section-kicker">先回忆，再对照</span>
          <h3 id="practice-title">回忆练习</h3>
        </div>
        <button className="button button-secondary" type="button" onClick={onExit}>
          退出练习
        </button>
      </div>

      {current ? (
        <div className="practice-content">
          <p className="practice-progress">
            第 {currentPosition} / {available.length} 张
          </p>
          <div className="practice-question" aria-live="polite">
            <span className="practice-label">问题</span>
            <p>{current.card.question}</p>
          </div>

          <label htmlFor="practice-reflection">先写下你想起的内容（可选）</label>
          <textarea
            id="practice-reflection"
            rows={4}
            value={reflection}
            onChange={(event) => setReflection(event.target.value)}
            aria-describedby="practice-reflection-hint"
          />
          <p id="practice-reflection-hint" className="field-hint">
            这段记录只用于本轮对照，不会写入本地数据。
          </p>

          {!revealed ? (
            <button
              className="button button-primary practice-reveal"
              type="button"
              onClick={() => setRevealed(true)}
            >
              我已先回忆，显示答案
            </button>
          ) : (
            <>
              <div className="practice-answer" aria-live="polite">
                <h4>参考答案</h4>
                <p>{current.card.answer}</p>
              </div>
              <p className="practice-self-rating">
                对照自己的回忆，选择一个当前判断；这里不会评分，也不会安排复习时间。
              </p>
              <div className="practice-actions">
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => handleMark('again')}
                >
                  再练一次
                </button>
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => handleMark('mastered')}
                >
                  已掌握
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="practice-complete">
          <h4>本轮练习结束</h4>
          <p>本轮卡片已处理完。自评只记录为当前状态，不代表自动复习计划。</p>
          <div className="practice-actions">
            <button className="button button-primary" type="button" onClick={restartSession}>
              再开始一轮
            </button>
            <button className="button button-secondary" type="button" onClick={onExit}>
              返回卡片
            </button>
          </div>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </section>
  );
}
