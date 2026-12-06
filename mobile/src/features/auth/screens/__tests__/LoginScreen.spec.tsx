import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { LoginScreen } from '../LoginScreen';
import * as firebase from '@/shared/auth/firebase-session';
import * as authApi from '@/shared/api/auth.client';
import { useAuthStore } from '@/shared/auth/authStore';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/shared/auth/firebase-session', () => ({
  signInWithGoogle: jest.fn(),
  signOutFirebase: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/shared/api/auth.client', () => ({
  authenticateWithGoogle: jest.fn(),
}));

describe('Google sign-in', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.getState().clearSession();
  });
  it('shows the welcome copy and automatic account creation guidance', () => {
    render(<LoginScreen />);
    expect(screen.getByText('أهلاً بك في ارتقِ')).toBeTruthy();
    expect(
      screen.getByText('تابع الحفظ والمراجعة وتقدّمك في حلقتك.'),
    ).toBeTruthy();
    expect(
      screen.getByText('يُنشأ حسابك تلقائياً عند تسجيل الدخول لأول مرة.'),
    ).toBeTruthy();
    expect(screen.getAllByTestId('google-sign-in-button')).toHaveLength(1);
  });
  it('uses a single Google sign-in button and establishes the backend role and local user ID', async () => {
    jest
      .mocked(firebase.signInWithGoogle)
      .mockResolvedValue('firebase-id-token');
    jest.mocked(authApi.authenticateWithGoogle).mockResolvedValue({
      id: 'local-id',
      role: 'Teacher',
      email: 'test@example.com',
      timezone: 'Africa/Tunis',
      full_name: null,
      gender: null,
    });
    const onLoginSuccess = jest.fn();
    render(<LoginScreen onLoginSuccess={onLoginSuccess} />);
    fireEvent.press(screen.getByTestId('google-sign-in-button'));
    await waitFor(() => expect(onLoginSuccess).toHaveBeenCalledWith('Teacher'));
    expect(authApi.authenticateWithGoogle).toHaveBeenCalledWith(
      'firebase-id-token',
    );
    expect(useAuthStore.getState()).toMatchObject({
      userId: 'local-id',
      role: 'Teacher',
      isAuthenticated: true,
    });
    expect(screen.queryByTestId('login-password-input')).toBeNull();
    expect(screen.queryByTestId('login-register-link')).toBeNull();
  });
  it('does not register a user when the Google picker is cancelled', async () => {
    jest.mocked(firebase.signInWithGoogle).mockResolvedValue(null);
    render(<LoginScreen />);
    fireEvent.press(screen.getByTestId('google-sign-in-button'));
    await waitFor(() =>
      expect(screen.getByTestId('google-sign-in-button')).not.toBeDisabled(),
    );
    expect(authApi.authenticateWithGoogle).not.toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
  it('shows an error and clears the provider session if provisioning fails', async () => {
    jest
      .mocked(firebase.signInWithGoogle)
      .mockResolvedValue('firebase-id-token');
    jest
      .mocked(authApi.authenticateWithGoogle)
      .mockRejectedValue(new Error('offline'));
    render(<LoginScreen />);
    fireEvent.press(screen.getByTestId('google-sign-in-button'));
    await waitFor(() =>
      expect(screen.getByTestId('login-general-error')).toBeTruthy(),
    );
    expect(firebase.signOutFirebase).toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
