import {
  creditAfterCorrection,
  validatedCoverage,
} from './memorization-correction';
it('rejects overlap and invalid ordinals but accepts adjacent ranges', () => {
  const first = { start_ordinal: 1, end_ordinal: 7 };
  expect(validatedCoverage([first], [first])).toBeNull();
  expect(validatedCoverage([], [{ ...first, start_ordinal: 0 }])).toBeNull();
  expect(validatedCoverage([], [{ ...first, start_ordinal: 8 }])).toBeNull();
  expect(
    validatedCoverage([first], [{ start_ordinal: 8, end_ordinal: 6214 }]),
  ).toEqual({ old: [[1, 7]], baseline: [[8, 6214]] });
});
it('adds work completed later today without duplicating old coverage', () => {
  expect(
    creditAfterCorrection(
      { date: '2026-12-29', revision: 'r', old: [[4, 5]], baseline: [[1, 3]] },
      [3, 8],
    ),
  ).toEqual([
    [1, 3],
    [6, 8],
  ]);
});
it('changes only the edited tail after correcting a completed assignment', () => {
  const snapshot = {
    date: '2026-12-29',
    revision: 'r',
    old: [],
    baseline: [[3, 5] as [number, number]],
  };
  expect(creditAfterCorrection(snapshot, [1, 7], 5)).toEqual([[3, 7]]);
  expect(creditAfterCorrection(snapshot, [1, 4], 5)).toEqual([[3, 4]]);
});
