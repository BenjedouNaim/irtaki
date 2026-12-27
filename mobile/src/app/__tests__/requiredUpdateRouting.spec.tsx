import React from 'react';
import { Platform } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { render, screen, waitFor } from '@testing-library/react-native';
import { useRequiredUpdate } from '@/shared/updates/use-required-update';
import { restoreFirebaseToken } from '@/shared/auth/firebase-session';
import { request } from '@/shared/api/client';
import RootLayout from '../_layout';

jest.mock('@/global.css', () => ({}));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return { Stack: () => <Text>app-navigator</Text> };
});
jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual('react-native');
  return { GestureHandlerRootView: View };
});
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(),
  setOptions: jest.fn(),
  hideAsync: jest.fn(),
}));
jest.mock('@expo-google-fonts/noto-sans-arabic', () => ({
  useFonts: () => [true, null],
}));
jest.mock('@/shared/config/rtl', () => ({ enforceRTL: jest.fn() }));
jest.mock('@/shared/auth/firebase-session', () => ({
  restoreFirebaseToken: jest.fn(),
}));
jest.mock('@/shared/api/client', () => ({ request: jest.fn() }));
jest.mock('@/shared/updates/use-required-update', () => ({
  useRequiredUpdate: jest.fn(),
}));
jest.mock('@/shared/updates/required-update-screen', () => {
  const { Text } = jest.requireActual('react-native');
  return { RequiredUpdateScreen: () => <Text>required-update</Text> };
});
jest.mock('@/features/notifications/components/PushNotifications', () => ({
  PushNotifications: () => null,
}));

it('does not mount routes or restore a session until the Android policy permits access', async () => {
  const status = jest.mocked(useRequiredUpdate);
  jest.mocked(restoreFirebaseToken).mockResolvedValue('review-test-token');
  jest.mocked(request).mockResolvedValue({ id: 'test-user', role: 'User' });
  status.mockReturnValue('checking');
  const { rerender } = render(<RootLayout />);
  expect(screen.queryByText('app-navigator')).toBeNull();
  expect(restoreFirebaseToken).not.toHaveBeenCalled();

  status.mockReturnValue('required');
  rerender(<RootLayout />);
  expect(screen.getByText('required-update')).toBeTruthy();
  expect(screen.queryByText('app-navigator')).toBeNull();
  expect(restoreFirebaseToken).not.toHaveBeenCalled();

  status.mockReturnValue('allowed');
  rerender(<RootLayout />);
  await waitFor(() => expect(restoreFirebaseToken).toHaveBeenCalledTimes(1));
  expect(await screen.findByText('app-navigator')).toBeTruthy();
  expect(request).toHaveBeenCalledWith('/me', {
    skipAuth: true,
    headers: { Authorization: 'Bearer review-test-token' },
  });
  expect(screen.queryByText('required-update')).toBeNull();

  status.mockReturnValue('required');
  rerender(<RootLayout />);
  expect(screen.getByText('required-update')).toBeTruthy();
  expect(screen.queryByText('app-navigator')).toBeNull();
});

it('keeps the Android logo visible until the update check and session restore finish', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  try {
    const status = jest.mocked(useRequiredUpdate);
    status.mockReturnValue('checking');
    jest.mocked(SplashScreen.hideAsync).mockClear();
    jest.mocked(restoreFirebaseToken).mockResolvedValue(null);
    const { rerender } = render(<RootLayout />);
    expect(screen.getByTestId('startup-splash')).toBeTruthy();
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
    status.mockReturnValue('allowed');
    rerender(<RootLayout />);
    expect(screen.getByTestId('startup-splash')).toBeTruthy();
    expect(await screen.findByText('app-navigator')).toBeTruthy();
    expect(screen.queryByTestId('startup-splash')).toBeNull();
  } finally {
    platform.restore();
  }
});
