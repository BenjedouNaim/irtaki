import {
  compactRanges,
  expandRanges,
  type OrdinalRange,
  type MemorizationDirection,
  type MemorizationSuggestion,
} from './student-activity-plan';

export interface PreservedTasks {
  memo?: MemorizationSuggestion;
  credited?: boolean;
  recent?: OrdinalRange[];
  rotating?: OrdinalRange[];
}
export interface Correction {
  direction?: MemorizationDirection | null;
  preserved?: PreservedTasks | null;
  date: string;
  revision: string;
  old: OrdinalRange[];
  baseline: OrdinalRange[];
}
export interface Selection {
  start_ordinal: number;
  end_ordinal: number;
}
export function validatedCoverage(old: Selection[], program: Selection[]) {
  const used = new Set<number>();
  function collect(items: Selection[]) {
    const result: number[] = [];
    for (const item of items) {
      if (!item) return null;
      const { start_ordinal: start, end_ordinal: end } = item;
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 1 ||
        end > 6214 ||
        start > end
      )
        return null;
      for (let n = start; n <= end; n++) {
        if (used.has(n)) return null;
        used.add(n);
        result.push(n);
      }
    }
    return compactRanges(result);
  }
  const prior = collect(old),
    baseline = collect(program);
  return prior && baseline ? { old: prior, baseline } : null;
}

// Work finished after a correction still counts, except verses explicitly
// classified as memorized before joining.
export function creditAfterCorrection(
  snapshot: Correction,
  [start, end]: OrdinalRange,
  previousEnd: number | null = null,
) {
  const prior = new Set(expandRanges(snapshot.old));
  const program = new Set(expandRanges(snapshot.baseline));
  // Endpoint edits change just the tail. Replaying the full day would
  // restore verses deliberately removed in the correction.
  const creditedEnd = previousEnd ?? start - 1;
  for (let n = creditedEnd + 1; n <= end; n++)
    if (!prior.has(n)) program.add(n);
  for (let n = end + 1; n <= creditedEnd; n++) program.delete(n);
  return compactRanges(program);
}
