import { SurahOrdinalInfo } from './ayah-position';
import { HizbBoundaryRecord } from './hizb-boundary.repository.interface';
import { TUNISIAN_PAGES } from './tunisian-pages.data';

export type MemorizationDirection = 'forward' | 'reverse';
export type OrdinalRange = readonly [number, number];
export interface MemorizedDay {
  day: string;
  range: OrdinalRange;
}
export interface MemorizationSuggestion {
  start: number;
  end: number;
  maxEnd: number;
}

// Weight each word by its share of its *printed* Tunisian page. Four Madani
// ayahs cross a page boundary; both contributions belong to the same ayah.
// The weights are estimates for partial pages, not a change of Quran numbering.
const pageWeight = Array<number>(6215).fill(0);
for (const [start, counts] of TUNISIAN_PAGES) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  counts.forEach(
    (count, index) => (pageWeight[start + index] += count / total),
  );
}
export function ayahPageWeight(ordinal: number) {
  return pageWeight[ordinal];
}
export function expandRanges(ranges: readonly OrdinalRange[]): number[] {
  const result = new Set<number>();
  for (const [start, end] of ranges)
    for (let n = start; n <= end; n++) result.add(n);
  return [...result].sort((a, b) => a - b);
}
export function compactRanges(ordinals: Iterable<number>): OrdinalRange[] {
  const sorted = [...new Set(ordinals)].sort((a, b) => a - b);
  const result: [number, number][] = [];
  for (const n of sorted) {
    const last = result.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else result.push([n, n]);
  }
  return result;
}
export function pagesOf(ranges: readonly OrdinalRange[]) {
  return expandRanges(ranges).reduce((sum, n) => sum + pageWeight[n], 0);
}
export function hizbsOf(
  ranges: readonly OrdinalRange[],
  hizbs: readonly HizbBoundaryRecord[],
) {
  const selected = new Set(expandRanges(ranges));
  return hizbs.reduce((sum, h) => {
    let selectedWeight = 0,
      total = 0;
    for (let n = h.startOrdinal; n <= h.endOrdinal; n++) {
      total += pageWeight[n];
      if (selected.has(n)) selectedWeight += pageWeight[n];
    }
    return sum + selectedWeight / total;
  }, 0);
}
export function cycleLength(hizbs: number) {
  if (hizbs <= 4 + 1e-8) return 1;
  if (hizbs <= 10 + 1e-8) return 2;
  if (hizbs <= 20 + 1e-8) return 3;
  if (hizbs <= 30 + 1e-8) return 4;
  if (hizbs <= 45 + 1e-8) return 5;
  return 6;
}
function sequence(
  surahs: readonly SurahOrdinalInfo[],
  direction: MemorizationDirection,
) {
  const chapters = [...surahs].sort((a, b) =>
    direction === 'forward' ? a.number - b.number : b.number - a.number,
  );
  return chapters.flatMap((s) =>
    Array.from({ length: s.ayahCount }, (_, i) => s.ordinalOffset + i + 1),
  );
}
// Initial chronology is inferred from the selected surah order, with ayahs
// always ascending inside each surah. Later activity chronology is factual.
export function chronologicalCoverage(
  baseline: readonly OrdinalRange[],
  history: readonly MemorizedDay[],
  surahs: readonly SurahOrdinalInfo[],
  direction: MemorizationDirection,
): number[] {
  const selected = new Set(expandRanges(baseline));
  return [
    ...new Set([
      ...sequence(surahs, direction).filter((n) => selected.has(n)),
      ...history.flatMap((d) => expandRanges([d.range])),
    ]),
  ];
}
export function suggestMemorization(
  old: readonly OrdinalRange[],
  baseline: readonly OrdinalRange[],
  history: readonly MemorizedDay[],
  surahs: readonly SurahOrdinalInfo[],
  direction: MemorizationDirection,
): MemorizationSuggestion | null {
  const chronological = chronologicalCoverage(
    baseline,
    history,
    surahs,
    direction,
  );
  const known = new Set([...expandRanges(old), ...chronological]);
  const order = sequence(surahs, direction);
  const last = chronological.at(-1);
  const next =
    last === undefined
      ? direction === 'forward'
        ? (surahs.find((s) => s.number === 1)?.ayahCount ?? 0)
        : 0
      : order.indexOf(last) + 1;
  const start =
    order.slice(next).find((n) => !known.has(n)) ??
    order.slice(0, next).find((n) => !known.has(n));
  if (start === undefined) return null;
  const surah = surahs.find(
    (s) => start > s.ordinalOffset && start <= s.ordinalOffset + s.ayahCount,
  )!;
  let maxEnd = start;
  while (
    maxEnd < surah.ordinalOffset + surah.ayahCount &&
    !known.has(maxEnd + 1)
  )
    maxEnd++;
  let end = start,
    weight = 0,
    best = Infinity;
  for (let n = start; n <= maxEnd; n++) {
    weight += pageWeight[n];
    const distance = Math.abs(weight - 0.5);
    if (distance < best) {
      best = distance;
      end = n;
    }
    if (weight >= 0.5) break;
  }
  return { start, end, maxEnd };
}
function recentTen(chronological: readonly number[]) {
  let weight = 0;
  const recent = new Set<number>();
  for (let i = chronological.length - 1; i >= 0 && weight < 10 - 1e-8; i--) {
    const n = chronological[i];
    recent.add(n);
    weight += pageWeight[n];
  }
  return recent;
}
// Partition coverage in Quran order. Aim for equal page weight, preferring
// a surah end within four pages of the daily target; never fill a gap.
export function divideRevision(
  ordinals: readonly number[],
  days: number,
  surahs: readonly SurahOrdinalInfo[],
): OrdinalRange[][] {
  const ends = new Set(surahs.map((s) => s.ordinalOffset + s.ayahCount));
  const prefix = [0];
  for (const n of ordinals) prefix.push(prefix.at(-1)! + pageWeight[n]);
  const result: OrdinalRange[][] = [];
  let start = 0;
  const average = prefix.at(-1)! / days;
  for (let day = 0; day < days; day++) {
    const remaining = days - day;
    if (remaining === 1) {
      result.push(compactRanges(ordinals.slice(start)));
      break;
    }
    if (start >= ordinals.length) {
      result.push([]);
      continue;
    }
    const target = (prefix.at(-1)! - prefix[start]) / remaining;
    const maxEnd = Math.max(start + 1, ordinals.length - (remaining - 1));
    let closest = start + 1,
      preferred: number | undefined,
      best = Infinity,
      preferredDistance = Infinity;
    for (let end = start + 1; end <= maxEnd; end++) {
      const difference = Math.abs(prefix[end] - prefix[start] - target);
      if (difference < best) {
        closest = end;
        best = difference;
      }
      if (
        ends.has(ordinals[end - 1]) &&
        Math.abs(prefix[end] - prefix[start] - average) <= 4 &&
        Math.abs((prefix.at(-1)! - prefix[end]) / (remaining - 1) - average) <=
          4 &&
        difference <= 4 &&
        difference < preferredDistance
      ) {
        preferred = end;
        preferredDistance = difference;
      }
      if (prefix[end] - prefix[start] > target + 4) break;
    }
    const end = preferred ?? closest;
    result.push(compactRanges(ordinals.slice(start, end)));
    start = end;
  }
  return result;
}
export function dayNumber(date: string) {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
}
export function dateFromNumber(day: number) {
  return new Date(day * 86400000).toISOString().slice(0, 10);
}
export function planStudentDay(input: {
  startDate: string;
  today: string;
  old: readonly OrdinalRange[];
  baseline: readonly OrdinalRange[];
  history: readonly MemorizedDay[];
  surahs: readonly SurahOrdinalInfo[];
  hizbs: readonly HizbBoundaryRecord[];
  direction: MemorizationDirection;
}) {
  const { surahs, hizbs, direction, baseline, old } = input;
  const history = input.history
    .filter((h) => h.day < input.today)
    .sort((a, b) => a.day.localeCompare(b.day));
  const today = dayNumber(input.today);
  let start = dayNumber(input.startDate);
  if (today < start) throw new Error('Activity date predates membership');
  for (;;) {
    const cycleDate = dateFromNumber(start);
    const before = history.filter((h) => h.day < cycleDate);
    const chronological = chronologicalCoverage(
      baseline,
      before,
      surahs,
      direction,
    );
    const length = cycleLength(hizbsOf(compactRanges(chronological), hizbs));
    if (today < start + length) {
      const recentAtStart = recentTen(chronological);
      const rotating = chronological
        .filter((n) => !recentAtStart.has(n))
        .sort((a, b) => a - b);
      const portions = divideRevision(rotating, length, surahs);
      const recent = compactRanges([
        ...recentAtStart,
        ...history
          .filter((h) => h.day >= cycleDate)
          .flatMap((h) => expandRanges([h.range])),
      ]);
      const rotatingRanges = compactRanges(rotating);
      return {
        memorization: suggestMemorization(
          old,
          baseline,
          history,
          surahs,
          direction,
        ),
        recent,
        rotating: portions[today - start],
        cycle: {
          startDate: cycleDate,
          day: today - start + 1,
          length,
          portions,
          ahzabs: hizbsOf(rotatingRanges, hizbs),
          pages: pagesOf(rotatingRanges),
        },
      };
    }
    const nextEvent = history.find((h) => h.day >= cycleDate);
    // Skip unchanged cycles over long absences instead of materializing reports.
    const unchangedUntil = nextEvent
      ? Math.min(today, dayNumber(nextEvent.day))
      : today;
    start +=
      Math.max(1, Math.floor((unchangedUntil - start) / length)) * length;
  }
}
