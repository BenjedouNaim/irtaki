import React from 'react';
import { render } from '@testing-library/react-native';
import { useAuthStore } from '@/shared/auth';
import AppLayout from '../(app)/_layout';
import AuthLayout from '../(auth)/_layout';

const mockStack = jest.fn();
const mockScreen = jest.fn();

jest.mock('expo-router', () => {
  function Stack({
    children,
    screenOptions,
  }: {
    children?: React.ReactNode;
    screenOptions: unknown;
  }) {
    mockStack(screenOptions);
    return children ?? null;
  }
  Stack.Screen = (props: unknown) => {
    mockScreen(props);
    return null;
  };
  return { Stack, Redirect: () => null };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.getState().clearSession();
});

it('reserves the system navigation area for every authenticated role and onboarding', () => {
  useAuthStore.getState().setSession('token', 'User', 'user-1');
  render(<AppLayout />);
  expect(mockStack).toHaveBeenCalledWith(
    expect.objectContaining({
      contentStyle: expect.objectContaining({
        paddingTop: 24,
        paddingBottom: 48,
      }),
    }),
  );
  expect(mockScreen).toHaveBeenCalledWith(
    expect.objectContaining({
      name: 'user',
      options: expect.objectContaining({
        contentStyle: expect.objectContaining({ paddingBottom: 48 }),
      }),
    }),
  );
  for (const name of ['native-sheet', 'native-sheet-tall']) {
    const screen = mockScreen.mock.calls.find(
      ([props]) => props.name === name,
    )?.[0];
    expect(screen.options.contentStyle.paddingBottom).toBeUndefined();
  }
});

it('reserves the system navigation area during authentication too', () => {
  render(<AuthLayout />);
  expect(mockStack).toHaveBeenCalledWith(
    expect.objectContaining({
      contentStyle: expect.objectContaining({ paddingBottom: 48 }),
    }),
  );
});
