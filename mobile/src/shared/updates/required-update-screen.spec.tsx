import React from 'react';
import { Linking } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { RequiredUpdateScreen } from './required-update-screen';

jest.mock('expo-application', () => ({ applicationId: 'dev.irtaki.test' }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});

afterEach(() => jest.restoreAllMocks());

it('only offers the update action and opens the installed app Play listing', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  render(<RequiredUpdateScreen />);
  expect(screen.getByRole('header')).toHaveTextContent('تحديث التطبيق مطلوب');
  expect(screen.getAllByRole('button')).toHaveLength(1);
  fireEvent.press(screen.getByRole('button', { name: 'تحديث التطبيق' }));
  await waitFor(() =>
    expect(open).toHaveBeenCalledWith('market://details?id=dev.irtaki.test'),
  );
});

it('falls back to the HTTPS listing and shows a retryable error if neither opens', async () => {
  const open = jest
    .spyOn(Linking, 'openURL')
    .mockRejectedValue(new Error('no handler'));
  render(<RequiredUpdateScreen />);
  fireEvent.press(screen.getByRole('button', { name: 'تحديث التطبيق' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'تعذّر فتح المتجر. يرجى المحاولة مرة أخرى.',
  );
  expect(open).toHaveBeenCalledWith(
    'https://play.google.com/store/apps/details?id=dev.irtaki.test',
  );
  expect(screen.getByRole('button', { name: 'تحديث التطبيق' })).toBeEnabled();
});
