import type { MistakeEntry } from '../mistakes/model';
import type { RecallCard } from '../recall/model';
import type { StudyTask } from '../tasks/model';

export const OVERVIEW_PREVIEW_LIMIT = 3;

export interface OverviewQueue<T> {
  count: number;
  items: T[];
  remaining: number;
  warning: string | null;
}

export interface OverviewInput {
  tasks: StudyTask[];
  recallCards: RecallCard[];
  mistakes: MistakeEntry[];
  taskWarning: string | null;
  recallWarning: string | null;
  mistakeWarning: string | null;
}

export interface LearningOverviewQueues {
  tasks: OverviewQueue<StudyTask>;
  recallCards: OverviewQueue<RecallCard>;
  mistakes: OverviewQueue<MistakeEntry>;
}

function createQueue<T>(items: T[], warning: string | null): OverviewQueue<T> {
  const preview = items.slice(0, OVERVIEW_PREVIEW_LIMIT);
  return {
    count: items.length,
    items: preview,
    remaining: items.length - preview.length,
    warning,
  };
}

export function createLearningOverviewQueues(input: OverviewInput): LearningOverviewQueues {
  return {
    tasks: createQueue(input.tasks.filter((task) => !task.completed), input.taskWarning),
    recallCards: createQueue(
      input.recallCards.filter((card) => card.status === 'again'),
      input.recallWarning,
    ),
    mistakes: createQueue(
      input.mistakes.filter((entry) => entry.status === 'needs-review'),
      input.mistakeWarning,
    ),
  };
}
