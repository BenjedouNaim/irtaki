import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import { useRequiredUpdate } from './use-required-update';
import { checkRequiredUpdate } from './update-policy';

jest.mock('./update-policy', () => ({ checkRequiredUpdate: jest.fn() }));
const check = jest.mocked(checkRequiredUpdate);
let resume: (state: AppStateStatus) => void;
const remove = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    resume = listener;
    return { remove };
  });
});
afterEach(() => jest.restoreAllMocks());

it('holds startup, blocks on a higher minimum, and rechecks on resume', async () => {
  check.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  const { result, unmount } = renderHook(useRequiredUpdate);
  expect(result.current).toBe('checking');
  await waitFor(() => expect(result.current).toBe('required'));
  act(() => resume('active'));
  await waitFor(() => expect(result.current).toBe('allowed'));
  unmount();
  expect(remove).toHaveBeenCalled();
});

it('fails open when no decision is available', async () => {
  check.mockRejectedValueOnce(new Error('Firebase unavailable'));
  const { result } = renderHook(useRequiredUpdate);
  await waitFor(() => expect(result.current).toBe('allowed'));
});

it('does not clear an established block when the SDK fails on resume', async () => {
  check
    .mockResolvedValueOnce(true)
    .mockRejectedValueOnce(new Error('Firebase unavailable'));
  const { result } = renderHook(useRequiredUpdate);
  await waitFor(() => expect(result.current).toBe('required'));
  await act(async () => resume('active'));
  expect(result.current).toBe('required');
});

it.each(['ios', 'web'] as const)(
  'does not fetch Remote Config on %s',
  (platform) => {
    jest.replaceProperty(Platform, 'OS', platform);
    const { result } = renderHook(useRequiredUpdate);
    expect(result.current).toBe('allowed');
    expect(check).not.toHaveBeenCalled();
  },
);
