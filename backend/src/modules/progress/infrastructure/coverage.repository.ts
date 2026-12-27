import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import {
  CoverageRecord,
  ICoverageRepository,
} from '../domain/coverage.repository.interface';
import { MemorizationCoverageTypeOrmEntity } from './memorization-coverage.typeorm-entity';
import { CoverageIntervalTypeOrmEntity } from './coverage-interval.typeorm-entity';

import { CoverageSet } from '../domain/coverage-set';
import { AyahRange } from '../domain/ayah-range';
import { MemorizationProgressEngine } from '../domain/memorization-progress-engine';

interface RawAggregatedInterval {
  start_ordinal: number | string;
  end_ordinal: number | string;
}

interface RawCoverageWithIntervalsRow {
  id: string;
  membership_id: string;
  ahzab_completed: number | string;
  last_memorized_ordinal: number | string | null;
  updated_at: string | Date;
  intervals: RawAggregatedInterval[] | string | null;
}

@Injectable()
export class CoverageRepository implements ICoverageRepository {
  constructor(
    @InjectRepository(MemorizationCoverageTypeOrmEntity)
    private readonly coverageRepo: Repository<MemorizationCoverageTypeOrmEntity>,
  ) {}

  /** Seed only the progress within the program; old memorization remains a separate baseline. */
  async seedFromIntervals(
    membershipId: string,
    coverage: CoverageSet,
    hizbRanges: readonly AyahRange[],
    manager: EntityManager,
  ): Promise<void> {
    const coverageId = uuidv7();
    await manager.insert(MemorizationCoverageTypeOrmEntity, {
      id: coverageId,
      membershipId,
      ahzabCompleted: MemorizationProgressEngine.computeAhzabCompleted(
        coverage,
        hizbRanges,
      ),
      lastMemorizedOrdinal: null,
    });
    if (!coverage.isEmpty) {
      await manager.insert(
        CoverageIntervalTypeOrmEntity,
        coverage.intervals.map((range) => ({
          id: uuidv7(),
          coverageId,
          startOrdinal: range.startOrdinal,
          endOrdinal: range.endOrdinal,
        })),
      );
    }
  }

  async findByMembershipId(
    membershipId: string,
    manager: EntityManager = this.coverageRepo.manager,
  ): Promise<CoverageRecord | null> {
    // Single-statement atomic read using json_agg to guarantee internal consistency
    // across coverage and intervals under READ COMMITTED.
    const rows = await manager.query<RawCoverageWithIntervalsRow[]>(
      `SELECT c.id,
              c.membership_id,
              c.ahzab_completed,
              c.last_memorized_ordinal,
              c.updated_at::text AS updated_at,
              COALESCE(
                json_agg(
                  json_build_object(
                    'start_ordinal', i.start_ordinal,
                    'end_ordinal', i.end_ordinal
                  ) ORDER BY i.start_ordinal ASC
                ) FILTER (WHERE i.id IS NOT NULL),
                '[]'::json
              ) AS intervals
         FROM memorization_coverage c
         LEFT JOIN coverage_intervals i ON i.coverage_id = c.id
        WHERE c.membership_id = $1 AND c.deleted_at IS NULL
        GROUP BY c.id`,
      [membershipId],
    );

    if (!rows || rows.length === 0) {
      return null;
    }

    return this.hydrate(rows[0]);
  }

  async findActiveByUserId(userId: string): Promise<CoverageRecord | null> {
    const manager = this.coverageRepo.manager;
    // Single-statement atomic read using json_agg to guarantee internal consistency
    // across coverage and intervals under READ COMMITTED.
    const rows = await manager.query<RawCoverageWithIntervalsRow[]>(
      `SELECT c.id,
              c.membership_id,
              c.ahzab_completed,
              c.last_memorized_ordinal,
              c.updated_at::text AS updated_at,
              COALESCE(
                json_agg(
                  json_build_object(
                    'start_ordinal', i.start_ordinal,
                    'end_ordinal', i.end_ordinal
                  ) ORDER BY i.start_ordinal ASC
                ) FILTER (WHERE i.id IS NOT NULL),
                '[]'::json
              ) AS intervals
         FROM memorization_coverage c
         JOIN memberships m ON m.id = c.membership_id
         LEFT JOIN coverage_intervals i ON i.coverage_id = c.id
        WHERE m.user_id = $1
          AND m.state = 'Active'
          AND c.deleted_at IS NULL
        GROUP BY c.id`,
      [userId],
    );

    if (!rows || rows.length === 0) {
      return null;
    }

    return this.hydrate(rows[0]);
  }

  private hydrate(row: RawCoverageWithIntervalsRow): CoverageRecord {
    let parsedIntervals: RawAggregatedInterval[] = [];
    if (Array.isArray(row.intervals)) {
      parsedIntervals = row.intervals;
    } else if (typeof row.intervals === 'string') {
      try {
        parsedIntervals = JSON.parse(row.intervals) as RawAggregatedInterval[];
      } catch {
        parsedIntervals = [];
      }
    }

    return {
      id: row.id,
      membershipId: row.membership_id,
      ahzabCompleted: Number(row.ahzab_completed),
      lastMemorizedOrdinal:
        row.last_memorized_ordinal == null
          ? null
          : Number(row.last_memorized_ordinal),
      updatedAt: new Date(row.updated_at),
      intervals: parsedIntervals.map((i) => ({
        startOrdinal: Number(i.start_ordinal),
        endOrdinal: Number(i.end_ordinal),
      })),
    };
  }
}
