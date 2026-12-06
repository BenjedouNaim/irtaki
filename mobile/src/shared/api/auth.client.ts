import { request } from './client';
import type { MeResponse } from './me.client';
import { unregisterPushDevice } from '@/features/notifications/services/push-session';
import { signOutFirebase } from '../auth/firebase-session';
import { useAuthStore } from '../auth/authStore';

export async function authenticateWithGoogle(
  idToken: string,
): Promise<MeResponse> {
  return request<MeResponse>('/auth/google', {
    method: 'POST',
    skipAuth: true,
    body: {
      id_token: idToken,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  });
}

export async function logoutUser(): Promise<void> {
  try {
    await unregisterPushDevice();
  } finally {
    try {
      await signOutFirebase();
    } finally {
      useAuthStore.getState().clearSession();
    }
  }
}
