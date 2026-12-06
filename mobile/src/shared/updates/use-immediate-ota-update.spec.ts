import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import * as Updates from 'expo-updates';
import { useImmediateOtaUpdate } from './use-immediate-ota-update.android';

jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}));
const check = jest.mocked(Updates.checkForUpdateAsync);
const fetch = jest.mocked(Updates.fetchUpdateAsync);
const reload = jest.mocked(Updates.reloadAsync);
let changeState: (state: AppStateStatus) => void;
const remove = jest.fn();
const initialState = AppState.currentState;
const manifest = {} as Updates.Manifest;

beforeEach(() => {
  jest.resetAllMocks();
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    changeState = (state) => {
      AppState.currentState = state;
      listener(state);
    };
    return { remove };
  });
  check.mockResolvedValue({
    isAvailable: true,
    isRollBackToEmbedded: false,
    manifest,
    reason: undefined,
  });
  fetch.mockResolvedValue({
    isNew: true,
    isRollBackToEmbedded: false,
    manifest,
  });
  reload.mockResolvedValue();
});
afterEach(() => {
  AppState.currentState = initialState;
  jest.restoreAllMocks();
});

it('checks, downloads and immediately reloads a verified update once', async () => {
  renderHook(() => useImmediateOtaUpdate(true));
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  expect(check.mock.invocationCallOrder[0]).toBeLessThan(
    fetch.mock.invocationCallOrder[0],
  );
  expect(fetch.mock.invocationCallOrder[0]).toBeLessThan(
    reload.mock.invocationCallOrder[0],
  );
  await act(async () => changeState('active'));
  expect(check).toHaveBeenCalledTimes(1);
});

it('does not check while a mandatory store update is blocking the app', () => {
  renderHook(() => useImmediateOtaUpdate(false));
  expect(check).not.toHaveBeenCalled();
});

it('does not reload if the download fails', async () => {
  fetch.mockRejectedValueOnce(new Error('offline'));
  renderHook(() => useImmediateOtaUpdate(true));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  expect(reload).not.toHaveBeenCalled();
  await act(async () => changeState('active'));
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
});

it('waits until foreground if the app goes inactive during download', async () => {
  let finish!: (value: Updates.UpdateFetchResult) => void;
  fetch.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  renderHook(() => useImmediateOtaUpdate(true));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  act(() => changeState('background'));
  await act(async () =>
    finish({ isNew: true, isRollBackToEmbedded: false, manifest }),
  );
  expect(reload).not.toHaveBeenCalled();
  await act(async () => changeState('active'));
  expect(reload).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('applies a rollback-to-embedded directive', async () => {
  check.mockResolvedValue({
    isAvailable: false,
    isRollBackToEmbedded: true,
    manifest: undefined,
    reason: undefined,
  });
  fetch.mockResolvedValue({
    isNew: false,
    isRollBackToEmbedded: true,
    manifest: undefined,
  });
  renderHook(() => useImmediateOtaUpdate(true));
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
});

it('does not download or reload when no update is available', async () => {
  check.mockResolvedValue({
    isAvailable: false,
    isRollBackToEmbedded: false,
    manifest: undefined,
    reason:
      'noUpdateAvailableOnServer' as Updates.UpdateCheckResultNotAvailableReason,
  });
  renderHook(() => useImmediateOtaUpdate(true));
  await act(async () => {});
  expect(check).toHaveBeenCalledTimes(1);
  expect(fetch).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

it('does not reload a late download after the store gate blocks access', async () => {
  let finish!: (value: Updates.UpdateFetchResult) => void;
  fetch.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { rerender } = renderHook<void, { allowed: boolean }>(
    ({ allowed }) => useImmediateOtaUpdate(allowed),
    { initialProps: { allowed: true } },
  );
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  rerender({ allowed: false });
  await act(async () =>
    finish({ isNew: true, isRollBackToEmbedded: false, manifest }),
  );
  expect(reload).not.toHaveBeenCalled();
});
