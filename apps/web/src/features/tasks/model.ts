export interface StudyTask {
  id: string;
  title: string;
  completed: boolean;
  createdAt: string;
}

function createTaskId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createStudyTask(title: string): StudyTask {
  return {
    id: createTaskId(),
    title,
    completed: false,
    createdAt: new Date().toISOString(),
  };
}

export function toggleStudyTask(tasks: StudyTask[], taskId: string): StudyTask[] {
  return tasks.map((task) =>
    task.id === taskId ? { ...task, completed: !task.completed } : task,
  );
}

export function deleteStudyTask(tasks: StudyTask[], taskId: string): StudyTask[] {
  return tasks.filter((task) => task.id !== taskId);
}
