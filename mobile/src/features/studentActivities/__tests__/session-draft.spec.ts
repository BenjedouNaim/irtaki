import {
  draftTiming,
  elapsedMilliseconds,
  matchesSession,
  useSessionDraft,
} from '../session-draft';
import { manualTiming, validateManualTiming } from '../session-time';

jest.mock('../session-draft-storage', () => ({
  readSessionDraft: () => null,
  writeSessionDraft: jest.fn(),
}));

const key = {
  userId: 'student-a',
  date: '2026-12-20',
  kind: 'repetition' as const,
};
const now = Date.parse('2026-12-20T12:00:00Z');

beforeEach(() => useSessionDraft.getState().clear());

it('preserves count and excludes paused time, then completes on the 50th tap', () => {
  const actions = useSessionDraft.getState();
  actions.start(key, now);
  for (let i = 0; i < 18; i++) actions.countOne(now + 10_000 + i);
  actions.pause(now + 20_000);
  const paused = useSessionDraft.getState().draft!;
  expect(paused.count).toBe(18);
  expect(elapsedMilliseconds(paused, now + 40_000)).toBe(20_000);
  expect(actions.countOne(now + 40_000)).toBeNull();
  actions.resume(now + 40_000);
  for (let i = 0; i < 31; i++)
    expect(actions.countOne(now + 55_000 + i)).toBeNull();
  const completed = actions.countOne(now + 60_000)!;
  expect(completed.count).toBe(50);
  expect(draftTiming(completed)).toMatchObject({
    duration_seconds: 40,
    ended_at: '2026-12-20T12:01:00.000Z',
  });
  expect(actions.countOne(now + 61_000)).toBeNull();
  expect(draftTiming(actions.finish(now + 62_000)!)).toEqual(
    draftTiming(completed),
  );
});

it('includes elapsed time when the screen stops rendering', () => {
  const actions = useSessionDraft.getState();
  actions.start(key, now);
  actions.countOne(now + 2_000);

  const draft = useSessionDraft.getState().draft!;
  expect(elapsedMilliseconds(draft, now + 65_000)).toBe(65_000);
  expect(draft.count).toBe(1);
  expect(draft.runningSince).toBe(now);
});

it('scopes a draft to the same person, date, and task', () => {
  const actions = useSessionDraft.getState();
  actions.start(key, now);
  const session = useSessionDraft.getState().draft;
  expect(matchesSession(session, { ...key, userId: 'student-b' })).toBe(false);
  expect(matchesSession(session, { ...key, date: '2026-12-21' })).toBe(false);
  expect(matchesSession(session, { ...key, kind: 'memorization' })).toBe(false);
  actions.start({ ...key, date: '2026-12-21' }, now + 86_400_000);
  expect(useSessionDraft.getState().draft?.count).toBe(0);
});

it('converts manually entered local times to instants and rejects a reversed range', () => {
  expect(manualTiming(key.date, '11:30', '12:00', 'Africa/Tunis', now)).toEqual(
    {
      started_at: '2026-12-20T10:30:00.000Z',
      ended_at: '2026-12-20T11:00:00.000Z',
      duration_seconds: 1800,
    },
  );
  expect(
    manualTiming(key.date, '12:00', '11:30', 'Africa/Tunis', now),
  ).toBeNull();
  expect(
    manualTiming(key.date, '13:00', '13:02', 'Africa/Tunis', now),
  ).toBeNull();
});

it('distinguishes future end times from reversed times in Tunis local time', () => {
  const validate = (end: string) =>
    validateManualTiming(
      '2026-12-31',
      '05:36',
      end,
      'Africa/Tunis',
      Date.parse('2026-12-31T05:38:00Z'),
    );
  expect(validate('07:36')).toEqual({
    timing: null,
    message: 'لا يمكن أن يكون وقت الانتهاء في المستقبل.',
  });
  expect(validate('05:30').message).toBe(
    'يجب أن يكون وقت الانتهاء بعد وقت البدء.',
  );
  expect(validate('06:38').message).toBeNull();
});
