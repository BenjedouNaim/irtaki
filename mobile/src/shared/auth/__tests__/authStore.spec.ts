import { useAuthStore } from '../authStore';

describe('AuthStore', () => {
  beforeEach(() => useAuthStore.getState().clearSession());
  it('stores the local user ID separately from Firebase identity', () => {
    useAuthStore
      .getState()
      .setSession('firebase-id-token', 'Student', 'local-user-id');
    expect(useAuthStore.getState()).toMatchObject({
      accessToken: 'firebase-id-token',
      userId: 'local-user-id',
      role: 'Student',
      isAuthenticated: true,
      isLoading: false,
    });
  });
  it('clears all identity and session fields', () => {
    useAuthStore
      .getState()
      .setSession('firebase-id-token', 'Student', 'local-user-id');
    useAuthStore.getState().clearSession();
    expect(useAuthStore.getState()).toMatchObject({
      accessToken: null,
      userId: null,
      role: null,
      isAuthenticated: false,
    });
  });
});
