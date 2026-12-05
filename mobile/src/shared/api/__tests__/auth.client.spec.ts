import { logoutUser } from '../auth.client';
import { useAuthStore } from '../../auth/authStore';
import { signOutFirebase } from '../../auth/firebase-session';
import { unregisterPushDevice } from '@/features/notifications/services/push-session';

jest.mock('@/features/notifications/services/push-session', () => ({
  unregisterPushDevice: jest.fn(),
}));

describe('logoutUser', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.getState().setSession('firebase-token', 'Student', 'local-id');
  });

  it('unregisters push while authenticated, then ends the Firebase session', async () => {
    jest.mocked(unregisterPushDevice).mockImplementationOnce(async () => {
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(signOutFirebase).not.toHaveBeenCalled();
    });
    await logoutUser();
    expect(signOutFirebase).toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('still signs out if push cleanup fails', async () => {
    jest
      .mocked(unregisterPushDevice)
      .mockRejectedValueOnce(new Error('Offline'));
    await expect(logoutUser()).rejects.toThrow();
    expect(signOutFirebase).toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
