import * as SecureStore from 'expo-secure-store';

const key = 'irtaki-activity-session';

export function readSessionDraft(): string | null {
  return SecureStore.getItem(key);
}

export function writeSessionDraft(payload: string) {
  SecureStore.setItem(key, payload);
}
