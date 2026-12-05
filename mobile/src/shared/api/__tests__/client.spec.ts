import { apiClient, getBaseUrl } from '../client';
import { useAuthStore } from '../../auth/authStore';
import * as firebase from '../../auth/firebase-session';
import { ApiError, NetworkError } from '../types';

jest.mock('../../auth/firebase-session', () => ({
  getFirebaseToken: jest.fn(),
}));

describe('ApiClient', () => {
  const originalFetch = global.fetch;
  beforeEach(() => {
    useAuthStore.getState().clearSession();
    jest.resetAllMocks();
  });
  afterEach(() => {
    global.fetch = originalFetch;
  });
  it('resolves base URL', () => expect(getBaseUrl().endsWith('/')).toBe(false));
  it('attaches the current Firebase ID token', async () => {
    jest.mocked(firebase.getFirebaseToken).mockResolvedValue('current-token');
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: '123' }),
    });
    expect(await apiClient.get('/me')).toEqual({ id: '123' });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/me'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer current-token',
        }),
      }),
    );
  });
  it('throws ApiError for HTTP errors', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        statusCode: 422,
        error: 'VALIDATION_ERROR',
        message: 'بيانات غير صالحة',
      }),
    });
    await expect(apiClient.post('/join-requests', {})).rejects.toThrow(
      ApiError,
    );
  });
  it('throws NetworkError for network failures', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('Failed to connect'));
    await expect(apiClient.get('/groups')).rejects.toThrow(NetworkError);
  });
  it('refreshes via Firebase and retries a 401 once', async () => {
    useAuthStore.getState().setSession('old-token', 'Student', 'local-id');
    jest
      .mocked(firebase.getFirebaseToken)
      .mockResolvedValueOnce('old-token')
      .mockResolvedValueOnce('new-token');
    const fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 401 })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
      });
    global.fetch = fetch;
    expect(await apiClient.get('/me/dashboard')).toEqual({ success: true });
    expect(firebase.getFirebaseToken).toHaveBeenCalledWith(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][1].headers.Authorization).toBe(
      'Bearer new-token',
    );
    expect(useAuthStore.getState().accessToken).toBe('new-token');
  });
});
