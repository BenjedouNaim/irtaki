import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { useRequiredUpdate } from '@/shared/updates/use-required-update';
import { refreshAccessToken } from '@/shared/api/client';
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
  hideAsync: jest.fn(),
}));
jest.mock('@expo-google-fonts/noto-sans-arabic', () => ({
  useFonts: () => [true, null],
}));
jest.mock('@/shared/config/rtl', () => ({ enforceRTL: jest.fn() }));
jest.mock('@/shared/api/client', () => ({ refreshAccessToken: jest.fn() }));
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
  status.mockReturnValue('checking');
  const { rerender } = render(<RootLayout />);
  expect(screen.queryByText('app-navigator')).toBeNull();
  expect(refreshAccessToken).not.toHaveBeenCalled();

  status.mockReturnValue('required');
  rerender(<RootLayout />);
  expect(screen.getByText('required-update')).toBeTruthy();
  expect(screen.queryByText('app-navigator')).toBeNull();
  expect(refreshAccessToken).not.toHaveBeenCalled();

  status.mockReturnValue('allowed');
  rerender(<RootLayout />);
  await waitFor(() => expect(refreshAccessToken).toHaveBeenCalledTimes(1));
  expect(await screen.findByText('app-navigator')).toBeTruthy();
  expect(screen.queryByText('required-update')).toBeNull();

  status.mockReturnValue('required');
  rerender(<RootLayout />);
  expect(screen.getByText('required-update')).toBeTruthy();
  expect(screen.queryByText('app-navigator')).toBeNull();
});
