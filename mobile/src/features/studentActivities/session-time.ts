import type { SessionTiming } from '@/shared/api/activities.client';

export function clockText(time: number | string, timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(time));
}

export function sessionDate(time: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(time)
    .split('/');
  return parts.reverse().join('-');
}

export function stopwatchText(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

export function durationText(seconds: number) {
  if (seconds < 60) return `${seconds} ثانية`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  const minuteText =
    minutes === 1
      ? 'دقيقة واحدة'
      : minutes === 2
        ? 'دقيقتان'
        : minutes <= 10
          ? `${minutes} دقائق`
          : `${minutes} دقيقة`;
  return remainder ? `${minuteText} و${remainder} ثانية` : minuteText;
}

function clockInstant(date: string, time: string, timeZone: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const target = Date.parse(`${date}T${time}:00Z`);
  let instant = target;
  // Interpret the chosen wall time in the activity timezone, which may
  // differ from the device timezone used by the native time picker.
  for (let attempt = 0; attempt < 3; attempt++) {
    const day = sessionDate(instant, timeZone);
    const clock = clockText(instant, timeZone);
    if (day === date && clock === time) return instant;
    instant += target - Date.parse(`${day}T${clock}:00Z`);
  }
  return null;
}

export function manualTiming(
  date: string,
  startTime: string,
  endTime: string,
  timeZone: string,
  now: number,
): SessionTiming | null {
  const start = clockInstant(date, startTime, timeZone);
  const end = clockInstant(date, endTime, timeZone);
  if (start === null || end === null || end <= start || end > now) return null;
  return {
    started_at: new Date(start).toISOString(),
    ended_at: new Date(end).toISOString(),
    duration_seconds: (end - start) / 1000,
  };
}
