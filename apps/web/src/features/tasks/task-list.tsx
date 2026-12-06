import type { StudyTask } from './model';
import { recordAnchorId } from '../../shared/record-anchor-id';

interface TaskListProps {
  tasks: StudyTask[];
  onToggle: (taskId: string) => void;
  onDelete: (taskId: string) => void;
}

export function TaskList({ tasks, onToggle, onDelete }: TaskListProps) {
  const pendingCount = tasks.filter((task) => !task.completed).length;
  const completedCount = tasks.length - pendingCount;

  return (
    <section id="learning-tasks" className="task-section" aria-labelledby="task-list-title">
      <div className="section-heading">
        <div>
          <span className="section-kicker">慢慢来，一件一件完成</span>
          <h2 id="task-list-title">学习任务</h2>
        </div>
        <p className="task-count" aria-live="polite">
          <span>{pendingCount} 项待完成</span>
          <span className="count-divider" aria-hidden="true">·</span>
          <span>{completedCount} 项已完成</span>
        </p>
      </div>

      {tasks.length === 0 ? (
        <div className="empty-state">
          <span className="empty-mark" aria-hidden="true">
            <svg viewBox="0 0 40 40" fill="none">
              <path d="M8.5 10.5c4.4-1.7 8.2-.9 11.5 2.3v18c-3.3-3.2-7.1-4-11.5-2.3v-18Z" />
              <path d="M31.5 10.5c-4.4-1.7-8.2-.9-11.5 2.3v18c3.3-3.2 7.1-4 11.5-2.3v-18Z" />
              <path d="M12 15.5c2.2-.5 4.1-.1 5.8 1.1M12 20c2.2-.5 4.1-.1 5.8 1.1M28 15.5c-2.2-.5-4.1-.1-5.8 1.1M28 20c-2.2-.5-4.1-.1-5.8 1.1" />
            </svg>
          </span>
          <h3>这里还没有学习任务</h3>
          <p>写下第一件想学会的事，完成后回来勾选它。</p>
        </div>
      ) : (
        <ul className="task-list">
          {tasks.map((task) => (
            <li
              id={recordAnchorId('task', task.id)}
              className={`task-row${task.completed ? ' is-complete' : ''}`}
              key={task.id}
              tabIndex={-1}
            >
              <label className="task-toggle">
                <input
                  type="checkbox"
                  checked={task.completed}
                  onChange={() => onToggle(task.id)}
                  aria-label={`${task.completed ? '取消完成' : '完成'}：${task.title}`}
                />
                <span className="checkmark" aria-hidden="true">
                  <svg viewBox="0 0 18 18" fill="none">
                    <path d="m4 9.2 3.1 3.1L14 5.8" />
                  </svg>
                </span>
                <span className="task-title">{task.title}</span>
              </label>
              <button
                className="button-delete"
                type="button"
                onClick={() => onDelete(task.id)}
                aria-label={`删除任务：${task.title}`}
              >
                删除
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
