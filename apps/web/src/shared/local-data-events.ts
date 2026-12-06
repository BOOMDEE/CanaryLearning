export const LOCAL_DATA_CHANGED_EVENT = 'canarylearning:local-data-changed';

export function announceLocalDataChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(LOCAL_DATA_CHANGED_EVENT));
}
