import {
  addDays,
  localDateInTimezone,
} from '../../../shared/calendar/local-date';

export const REQUIRED_REPETITIONS = 50;

export interface SessionTiming {
  started_at: string;
  ended_at: string;
  duration_seconds: number;
}

export function validSessionTiming(
  timing: SessionTiming,
  day: string,
  timezone: string,
  now: Date,
): boolean {
  const start = new Date(timing.started_at);
  const end = new Date(timing.ended_at);
  const spanSeconds = (end.getTime() - start.getTime()) / 1000;
  return (
    Number.isInteger(timing.duration_seconds) &&
    timing.duration_seconds >= 0 &&
    timing.duration_seconds <= spanSeconds &&
    end.getTime() <= now.getTime() &&
    localDateInTimezone(start, timezone) >= day &&
    localDateInTimezone(end, timezone) <= addDays(day, 1)
  );
}
