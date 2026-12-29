import { countdown, deadline, preferredDay } from '../activity-deadline';
import { manualTiming } from '../session-time';

const zone = 'Africa/Tunis';
const day = '2026-12-30';
const end = Date.parse('2026-12-31T07:00Z');
it('uses local 08:00 across timezones and local daylight transitions', () => {
  expect(deadline(day, zone)).toBe(end);
  expect(preferredDay(end - 1, zone, null, 'u')).toBe(day);
  expect(preferredDay(end, zone, null, 'u')).toBe('2026-12-31');
  expect(preferredDay(end, 'America/New_York', null, 'u')).toBe(day);
  expect(deadline('2026-03-28', 'Europe/Paris')).toBe(
    Date.parse('2026-03-29T06:00Z'),
  );
});
it('extends only a matching started session', () => {
  const draft = {
    date: day,
    userId: 'u',
    kind: 'repetition' as const,
    startedAt: end - 10,
    runningSince: end - 10,
    count: 12,
    finishedAt: null,
    elapsedMs: 0,
  };
  expect(preferredDay(end + 1, zone, draft, 'u')).toBe(day);
  expect(preferredDay(end + 1, zone, draft, 'v')).toBe('2026-12-31');
  expect(preferredDay(end + 1, zone, { ...draft, startedAt: end }, 'u')).toBe(
    '2026-12-31',
  );
});
it('shows urgency and remaining time for unfinished tasks', () => {
  const hour = 3600000;
  expect(countdown(8 * hour + 1, false).tone).toBe('secondary');
  expect(countdown(8 * hour, false).tone).toBe('warning');
  expect(countdown(2 * hour, false).tone).toBe('error');
  expect(countdown(1, false)).toEqual({ text: 'متبقّي دقيقة', tone: 'error' });
  expect(countdown(25 * hour + 25 * 60000, false).text).toBe(
    'متبقّي 25 ساعة و25 دقيقة',
  );
});
it.each([25 * 3600000, 1])(
  'replaces the countdown on completion with %i ms left',
  (ms) => {
    expect(countdown(ms, true)).toEqual({
      text: 'أتممت وردك',
      tone: 'success',
    });
  },
);
it('interprets post-midnight manual times in the student timezone', () => {
  expect(manualTiming(day, '23:50', '00:10', zone, end)?.duration_seconds).toBe(
    1200,
  );
  expect(manualTiming(day, '01:00', '02:00', zone, end)?.started_at).toBe(
    '2026-12-31T00:00:00.000Z',
  );
});
