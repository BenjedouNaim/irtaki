import {
  clearWithin,
  fullySelected,
  intersects,
  normalize,
  toAyahRanges,
  within,
} from '../coverageSelection';
const interval = (start_ordinal: number, end_ordinal: number) => ({
  start_ordinal,
  end_ordinal,
});
describe('onboarding coverage intervals', () => {
  it('normalizes adjacent and overlapping ranges without filling gaps', () => {
    expect(
      normalize([
        interval(20, 30),
        interval(1, 10),
        interval(8, 15),
        interval(16, 19),
        interval(40, 45),
      ]),
    ).toEqual([interval(1, 30), interval(40, 45)]);
  });
  it('clears one hizb without removing either side of a cross-hizb selection', () => {
    const coverage = [interval(10, 80)];
    expect(clearWithin(coverage, interval(30, 50))).toEqual([
      interval(10, 29),
      interval(51, 80),
    ]);
    expect(within(coverage, interval(30, 50))).toEqual([interval(30, 50)]);
  });
  it('distinguishes adjacency and overlap', () => {
    expect(intersects(interval(1, 10), interval(11, 20))).toBe(false);
    expect(intersects(interval(1, 10), interval(10, 11))).toBe(true);
    expect(fullySelected([interval(1, 10)], interval(2, 10))).toBe(true);
    expect(fullySelected([interval(1, 10)], interval(2, 11))).toBe(false);
  });
  it('submits Quran coordinates rather than internal ordinals', () => {
    const surahs = [
      { number: 1, name_ar: 'الفاتحة', ayah_count: 7, ordinal_offset: 0 },
      { number: 2, name_ar: 'البقرة', ayah_count: 286, ordinal_offset: 7 },
    ];
    expect(toAyahRanges([interval(5, 9)], surahs)).toEqual([
      { from: { surah: 1, ayah: 5 }, to: { surah: 2, ayah: 2 } },
    ]);
  });
});
