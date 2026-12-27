import Constants from 'expo-constants';
import { useAuthStore } from '../auth/authStore';
import { getFirebaseToken, signOutFirebase } from '../auth/firebase-session';
import { unregisterPushDevice } from '@/features/notifications/services/push-session';
import {
  ApiError,
  ApiErrorEnvelope,
  NetworkError,
  RequestOptions,
} from './types';

export function getBaseUrl(): string {
  const envUrl =
    process.env.EXPO_PUBLIC_API_BASE_URL ||
    process.env.EXPO_PUBLIC_API_URL ||
    (Constants.expoConfig?.extra?.apiUrl as string | undefined);

  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }

  return 'http://localhost:3000/api/v1';
}

async function currentToken(forceRefresh = false): Promise<string | null> {
  const userId = useAuthStore.getState().userId;
  const token = await getFirebaseToken(forceRefresh);
  if (useAuthStore.getState().userId !== userId) return null;
  if (token && userId) useAuthStore.setState({ accessToken: token });
  return token;
}

export async function refreshAccessToken(): Promise<string | null> {
  return currentToken(true);
}

export async function request<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const baseUrl = getBaseUrl();
  const normalizedEndpoint = endpoint.startsWith('/')
    ? endpoint
    : `/${endpoint}`;

  let urlString = `${baseUrl}${normalizedEndpoint}`;
  if (options.params) {
    const searchParams = new URLSearchParams();
    Object.entries(options.params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });
    const query = searchParams.toString();
    if (query) {
      urlString += (urlString.includes('?') ? '&' : '?') + query;
    }
  }

  const { skipAuth, body, headers: customHeaders, ...restOptions } = options;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(customHeaders as Record<string, string>),
  };

  const callerId = useAuthStore.getState().userId;
  if (!skipAuth) {
    if (useAuthStore.getState().role === 'Supervisor')
      headers['X-Active-Role'] = 'Supervisor';
    let accessToken: string | null;
    try {
      accessToken = await currentToken();
    } catch {
      throw new NetworkError(
        'تعذر التحقق من الجلسة. يرجى التحقق من اتصال الإنترنت.',
      );
    }
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(urlString, {
      ...restOptions,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new NetworkError(
      err instanceof Error ? err.message : 'Network request failed',
    );
  }

  // Handle 401 unauthorized & silent refresh
  if (
    response.status === 401 &&
    !skipAuth &&
    useAuthStore.getState().userId === callerId
  ) {
    let newAccessToken: string | null;
    try {
      newAccessToken = await refreshAccessToken();
    } catch {
      throw new NetworkError(
        'تعذر تجديد الجلسة. يرجى التحقق من اتصال الإنترنت.',
      );
    }
    if (newAccessToken) {
      headers.Authorization = `Bearer ${newAccessToken}`;
      try {
        response = await fetch(urlString, {
          ...restOptions,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      } catch (err: unknown) {
        throw new NetworkError(
          err instanceof Error ? err.message : 'Network request failed',
        );
      }
    }
  }

  if (
    response.status === 401 &&
    !skipAuth &&
    callerId &&
    useAuthStore.getState().userId === callerId
  ) {
    // A confirmed unauthorized session must not leave protected screens open.
    await unregisterPushDevice().catch(() => {});
    if (useAuthStore.getState().userId === callerId) {
      await signOutFirebase().catch(() => {});
      useAuthStore.getState().clearSession();
    }
  }

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  if (!response.ok) {
    let errorEnvelope: ApiErrorEnvelope;
    try {
      errorEnvelope = await response.json();
    } catch {
      errorEnvelope = {
        statusCode: response.status,
        error: 'HTTP_ERROR',
        message: 'حدث خطأ في الاتصال بالخادم',
      };
    }
    throw new ApiError(errorEnvelope);
  }

  return (await response.json()) as T;
}

export const apiClient = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'GET' }),
  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'POST', body }),
  patch: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'PATCH', body }),
  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'PUT', body }),
  delete: <T>(endpoint: string, options?: RequestOptions) =>
    request<T>(endpoint, { ...options, method: 'DELETE' }),
};
