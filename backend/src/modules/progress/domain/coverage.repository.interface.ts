import { EntityManager } from 'typeorm';

export const COVERAGE_REPOSITORY = Symbol('COVERAGE_REPOSITORY');

/** One `coverage_intervals` row (DBT-10), ordinal space. */
export interface CoverageIntervalRecord {
  startOrdinal: number;
  endOrdinal: number;
}

/** One `memorization_coverage` row (DBT-09) with its interval set. */
export interface CoverageRecord {
  id: string;
  membershipId: string;
  ahzabCompleted: number;
  lastMemorizedOrdinal: number | null;
  updatedAt: Date;
  /** Ascending by startOrdinal; disjoint and non-adjacent (VO-07). */
  intervals: CoverageIntervalRecord[];
}
export interface ICoverageRepository {
  /**
   * The live (non-soft-deleted) coverage of a membership. Pass the caller's
   * `EntityManager` to read inside a use-case-owned transaction (ADR-028).
   * No row lock: TS §20 resolves concurrency without row-locking or elevated
   * isolation.
   */
  findByMembershipId(
    membershipId: string,
    manager?: EntityManager,
  ): Promise<CoverageRecord | null>;

  /**
   * Own-scope read (API-041): the live coverage of the caller's Active
   * membership, resolved by one indexed lookup joined on `memberships` with
   * `user_id = :caller` (TS §15.2 — scope applied in the query, never
   * post-filtered). Null when the caller has no Active membership or its
   * coverage is not live.
   */
  findActiveByUserId(userId: string): Promise<CoverageRecord | null>;
}
