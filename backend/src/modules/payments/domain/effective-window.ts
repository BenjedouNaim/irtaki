/**
 * `EffectiveWindow(membership m)` (SAS §18.1, FR-WR-09/10, DEC-C03):
 *   [ m.started_at , min( today , m.ended_at ?? ∞ , m.group.archived_at ?? ∞ ) ]
 * Both bounds are inclusive `YYYY-MM-DD` dates in the student's timezone.
 */
export interface EffectiveWindow {
  from: string;
  to: string;
}

export interface EffectiveWindowInput {
  /** `memberships.started_at` (DATE). */
  startedAt: string;
  /** Today in `User.timezone` (T-01, INV-27). */
  today: string;
  /** `memberships.ended_at` (DATE), null while Active. */
  endedAt: string | null;
  /** `groups.archived_at` as a student-local calendar date, null while Active. */
  archivedAt: string | null;
}

/** ISO `YYYY-MM-DD` strings order lexicographically, so `<` is date order. */
function minDate(...dates: Array<string | null>): string {
  return dates
    .filter((d): d is string => d !== null)
    .reduce((min, d) => (d < min ? d : min));
}

export function computeEffectiveWindow(
  input: EffectiveWindowInput,
): EffectiveWindow {
  return {
    from: input.startedAt,
    to: minDate(input.today, input.endedAt, input.archivedAt),
  };
}
