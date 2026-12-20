const key = 'irtaki-activity-session';

export function readSessionDraft(): string | null {
  return typeof window === 'undefined'
    ? null
    : window.localStorage.getItem(key);
}

export function writeSessionDraft(payload: string) {
  if (typeof window !== 'undefined') window.localStorage.setItem(key, payload);
}
