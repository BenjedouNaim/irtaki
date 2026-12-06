import type { SurahDto } from '@/shared/api/quran.client';
import type {
  AyahPosition,
  AyahRange,
} from '@/features/progress/utils/ayahRange';

export interface Interval {
  start_ordinal: number;
  end_ordinal: number;
}

export function intersects(a: Interval, b: Interval): boolean {
  return a.start_ordinal <= b.end_ordinal && b.start_ordinal <= a.end_ordinal;
}

/** A draft interval set is canonical, sorted, disjoint and nonadjacent. */
export function normalize(ranges: readonly Interval[]): Interval[] {
  const result: Interval[] = [];
  for (const range of [...ranges].sort(
    (a, b) => a.start_ordinal - b.start_ordinal,
  )) {
    const last = result.at(-1);
    if (last && range.start_ordinal <= last.end_ordinal + 1) {
      last.end_ordinal = Math.max(last.end_ordinal, range.end_ordinal);
    } else {
      result.push({ ...range });
    }
  }
  return result;
}

export function within(
  ranges: readonly Interval[],
  bounds: Interval,
): Interval[] {
  return ranges
    .filter((r) => intersects(r, bounds))
    .map((r) => ({
      start_ordinal: Math.max(r.start_ordinal, bounds.start_ordinal),
      end_ordinal: Math.min(r.end_ordinal, bounds.end_ordinal),
    }));
}

export function clearWithin(
  ranges: readonly Interval[],
  bounds: Interval,
): Interval[] {
  return ranges.flatMap((r) => {
    if (!intersects(r, bounds)) return [r];
    const remaining: Interval[] = [];
    if (r.start_ordinal < bounds.start_ordinal)
      remaining.push({
        start_ordinal: r.start_ordinal,
        end_ordinal: bounds.start_ordinal - 1,
      });
    if (r.end_ordinal > bounds.end_ordinal)
      remaining.push({
        start_ordinal: bounds.end_ordinal + 1,
        end_ordinal: r.end_ordinal,
      });
    return remaining;
  });
}

export function fullySelected(
  ranges: readonly Interval[],
  bounds: Interval,
): boolean {
  return ranges.some(
    (r) =>
      r.start_ordinal <= bounds.start_ordinal &&
      r.end_ordinal >= bounds.end_ordinal,
  );
}

export function toInterval(
  range: AyahRange,
  surahs: readonly SurahDto[],
): Interval {
  const start = surahs.find((s) => s.number === range.from.surah)!;
  const end = surahs.find((s) => s.number === range.to.surah)!;
  return {
    start_ordinal: start.ordinal_offset + range.from.ayah,
    end_ordinal: end.ordinal_offset + range.to.ayah,
  };
}

export function fromOrdinal(
  ordinal: number,
  surahs: readonly SurahDto[],
): AyahPosition {
  const surah = surahs.find(
    (s) =>
      ordinal > s.ordinal_offset && ordinal <= s.ordinal_offset + s.ayah_count,
  );
  if (!surah) throw new Error('Invalid Quran reference ordinal');
  return { surah: surah.number, ayah: ordinal - surah.ordinal_offset };
}

export function formatInterval(
  interval: Interval,
  surahs: readonly SurahDto[],
): string {
  const start = fromOrdinal(interval.start_ordinal, surahs);
  const end = fromOrdinal(interval.end_ordinal, surahs);
  const name = (position: AyahPosition) =>
    surahs.find((s) => s.number === position.surah)!.name_ar;
  return start.surah === end.surah
    ? `${name(start)}، الآيات \u2066${start.ayah}–${end.ayah}\u2069`
    : `${name(start)} ${start.ayah} — ${name(end)} ${end.ayah}`;
}

export function toAyahRanges(
  intervals: readonly Interval[],
  surahs: readonly SurahDto[],
): AyahRange[] {
  return intervals.map((r) => ({
    from: fromOrdinal(r.start_ordinal, surahs),
    to: fromOrdinal(r.end_ordinal, surahs),
  }));
}
