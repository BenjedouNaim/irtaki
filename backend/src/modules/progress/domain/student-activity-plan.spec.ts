import { SURAHS_DATA } from '../../../../seed/quran/surahs.data';
import { HIZB_BOUNDARIES_DATA } from '../../../../seed/quran/hizb_boundaries.data';
import { TUNISIAN_PAGES } from './tunisian-pages.data';
import {
  compactRanges,
  cycleLength,
  divideRevision,
  expandRanges,
  pagesOf,
  planStudentDay,
  planStudentDays,
  dateFromNumber,
  dayNumber,
  suggestMemorization,
} from './student-activity-plan';
const surahs = SURAHS_DATA.map((s) => ({
  number: s.number,
  ayahCount: s.ayah_count,
  ordinalOffset: s.ordinal_offset,
}));
const hizbs = HIZB_BOUNDARIES_DATA.map((h) => ({
  hizbNumber: h.hizb_number,
  startOrdinal: h.start_ordinal,
  endOrdinal: h.end_ordinal,
  startSurah: h.start_surah,
  startAyah: h.start_ayah,
  endSurah: h.end_surah,
  endAyah: h.end_ayah,
}));
describe('student activities', () => {
  it('covers all 604 Tunisian pages with existing Madani ordinals', () => {
    expect(TUNISIAN_PAGES).toHaveLength(604);
    expect(pagesOf([[1, 6214]])).toBeCloseTo(604, 8);
    expect(TUNISIAN_PAGES[122][0]).toBe(surahs[4].ordinalOffset + 92);
    expect(TUNISIAN_PAGES[585][0]).toBe(surahs[80].ordinalOffset + 1);
  });
  it('uses exact cycle thresholds', () =>
    expect(
      [0, 4, 4.1, 10, 10.1, 20, 20.1, 30, 30.1, 45, 45.1].map(cycleLength),
    ).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6]));
  it('reverses surahs, never the ayahs inside them, and skips old coverage', () => {
    const nas = surahs[113],
      falaq = surahs[112];
    expect(
      suggestMemorization(
        [],
        [[nas.ordinalOffset + 1, 6214]],
        [],
        surahs,
        'reverse',
      )?.start,
    ).toBe(falaq.ordinalOffset + 1);
    const suggestion = suggestMemorization(
      [[falaq.ordinalOffset + 1, falaq.ordinalOffset + 2]],
      [[nas.ordinalOffset + 1, 6214]],
      [],
      surahs,
      'reverse',
    )!;
    expect(suggestion.start).toBe(falaq.ordinalOffset + 3);
    expect(suggestion.maxEnd).toBe(falaq.ordinalOffset + falaq.ayahCount);
  });
  it.each(['forward', 'reverse'] as const)(
    'continues a manual jump in %s order past covered surahs',
    (direction) => {
      const step = direction === 'forward' ? 1 : -1;
      const selected = surahs[50],
        skip = surahs[50 + step],
        target = surahs[50 + step * 2];
      const end = selected.ordinalOffset + selected.ayahCount;
      expect(
        suggestMemorization(
          [[skip.ordinalOffset + 1, skip.ordinalOffset + skip.ayahCount]],
          [[target.ordinalOffset + 1, target.ordinalOffset + 3]],
          [{ day: '2026-12-30', range: [end - 1, end] }],
          surahs,
          direction,
        )?.start,
      ).toBe(target.ordinalOffset + 4);
    },
  );
  it('keeps discontinued portions disjoint, in Quran order and approximately balanced', () => {
    const ranges = [
      [10, 200],
      [350, 500],
      [1100, 1500],
    ] as const;
    const ordinals = expandRanges(ranges);
    const portions = divideRevision(ordinals, 3, surahs);
    expect(portions.flatMap(expandRanges)).toEqual(ordinals);
    const mean = pagesOf(ranges) / 3;
    for (const portion of portions)
      expect(Math.abs(pagesOf(portion) - mean)).toBeLessThanOrEqual(4);
  });
  it('starts at Al-Baqarah for a new forward student and never crosses the next covered ayah', () => {
    const b = surahs[1].ordinalOffset;
    expect(
      suggestMemorization([[b + 3, b + 5]], [], [], surahs, 'forward'),
    ).toEqual({ start: b + 1, end: b + 2, maxEnd: b + 2 });
  });
  it('freezes rotating portions, adds yesterday memorization to recent and resets next cycle', () => {
    const end = hizbs[7].endOrdinal;
    const args = {
      startDate: '2026-12-01',
      today: '2026-12-01',
      old: [],
      baseline: [[1, end]] as const,
      history: [],
      surahs,
      hizbs,
      direction: 'forward' as const,
    };
    const first = planStudentDay(args);
    expect(first.cycle.length).toBe(2);
    const next = planStudentDay({
      ...args,
      today: '2026-12-02',
      history: [{ day: '2026-12-01', range: [end + 1, end + 3] }],
    });
    expect(next.cycle.portions).toEqual(first.cycle.portions);
    expect(expandRanges(next.recent)).toContain(end + 3);
    expect(expandRanges(first.recent)).not.toContain(end + 3);
    const renewed = planStudentDay({
      ...args,
      today: '2026-12-03',
      history: [{ day: '2026-12-01', range: [end + 1, end + 3] }],
    });
    expect(renewed.cycle.startDate).toBe('2026-12-03');
    expect(
      compactRanges([
        ...expandRanges(renewed.recent),
        ...renewed.cycle.portions.flatMap(expandRanges),
      ]),
    ).toEqual([[1, end + 3]]);
  });
  it.each(['forward', 'reverse'] as const)(
    'matches separate daily plans across cycles, coverage growth and gaps (%s)',
    (direction) => {
      const startDate = '2026-01-01';
      const baseline =
        direction === 'forward'
          ? ([
              [1, 400],
              [600, 720],
            ] as const)
          : ([
              [4700, 5000],
              [5700, 6214],
            ] as const);
      const old =
        direction === 'forward'
          ? ([[401, 420]] as const)
          : ([[5600, 5620]] as const);
      const history: { day: string; range: readonly [number, number] }[] = [];
      const first = dayNumber(startDate);
      for (let i = 0; i < 120; i++) {
        // Include long inactivity gaps and uneven memorization sizes.
        if (i % 7 === 0 || (i >= 30 && i < 60)) continue;
        const memo = suggestMemorization(
          old,
          baseline,
          history,
          surahs,
          direction,
        );
        if (!memo) break;
        history.push({
          day: dateFromNumber(first + i),
          range: [memo.start, i % 3 === 0 ? memo.start : memo.end],
        });
      }
      const input = {
        startDate,
        old,
        baseline,
        history,
        surahs,
        hizbs,
        direction,
      };
      const dates = [
        0, 1, 28, 29, 30, 32, 60, 75, 76, 77, 78, 79, 80, 81, 119, 120,
      ].map((i) => dateFromNumber(first + i));
      expect(planStudentDays(input, dates)).toEqual(
        dates.map((today) => planStudentDay({ ...input, today })),
      );
    },
  );
});
