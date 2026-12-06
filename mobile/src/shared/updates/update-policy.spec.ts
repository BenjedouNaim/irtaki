import { checkRequiredUpdate } from './update-policy.android';
import {
  ensureInitialized,
  fetchAndActivate,
  getRemoteConfig,
  getString,
  setConfigSettings,
} from '@react-native-firebase/remote-config';

jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0' }));
jest.mock('@react-native-firebase/remote-config', () => ({
  getRemoteConfig: jest.fn(() => ({})),
  ensureInitialized: jest.fn(),
  fetchAndActivate: jest.fn(),
  getString: jest.fn(),
  setConfigSettings: jest.fn(),
}));

const config = jest.mocked(getRemoteConfig);
const get = jest.mocked(getString);
const fetch = jest.mocked(fetchAndActivate);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(ensureInitialized).mockResolvedValue(undefined);
  jest.mocked(setConfigSettings).mockResolvedValue(undefined);
  fetch.mockResolvedValue(true);
  get.mockReturnValue('');
});

it('checks the activated remote version after fetching', async () => {
  get.mockReturnValueOnce('1.0.0').mockReturnValueOnce('1.1.0');
  await expect(checkRequiredUpdate()).resolves.toBe(true);
  expect(get).toHaveBeenCalledWith(
    config.mock.results[0].value,
    'min_android_version',
  );
});

it('allows access on outage if there is no cached version', async () => {
  fetch.mockRejectedValueOnce(new Error('network'));
  await expect(checkRequiredUpdate()).resolves.toBe(false);
});

it('enforces a cached version during an outage', async () => {
  get.mockReturnValue('1.1.0');
  fetch.mockRejectedValueOnce(new Error('network'));
  await expect(checkRequiredUpdate()).resolves.toBe(true);
});

it('unblocks the app when Firebase lowers the minimum', async () => {
  get.mockReturnValueOnce('1.1.0').mockReturnValueOnce('1.0.0');
  await expect(checkRequiredUpdate()).resolves.toBe(false);
});

it('uses the activated cache if the native fetch hangs', async () => {
  jest.useFakeTimers();
  try {
    get.mockReturnValue('1.1.0');
    fetch.mockReturnValueOnce(new Promise(() => {}));
    const result = checkRequiredUpdate();
    await jest.advanceTimersByTimeAsync(7_000);
    await expect(result).resolves.toBe(true);
  } finally {
    jest.useRealTimers();
  }
});
