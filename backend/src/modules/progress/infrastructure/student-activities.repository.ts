import type { SupervisorScope } from '../../identity/domain/user-role.enum';
import type { Correction } from '../domain/memorization-correction';
import { readWeeklyAttendance } from './weekly-attendance';
import {
  Injectable,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import type { SessionTiming } from '../domain/session-timing';
import {
  MemorizationDirection,
  OrdinalRange,
} from '../domain/student-activity-plan';

export interface ActivityRow {
  day: string;
  memo_start: number | null;
  memo_end: number | null;
  memo_done: boolean;
  memo_timing: SessionTiming | null;
  repetition_timing: SessionTiming | null;
  tafsir_done: boolean;
  recent_done: boolean;
  rotating_done: boolean;
}
export type ActivityTarget =
  string | { membershipId: string; scope: SupervisorScope };
export const gapsSql = `(SELECT jsonb_agg(jsonb_build_array(lower(gap),upper(gap))) FROM unnest(m.archive_gaps) gap)`;
export interface StudentActivityContext {
  archived_on?: string | null;
  gaps?: [string, string][] | null;
  full_name?: string;
  membership_id: string;
  started_at: string;
  advanced_through?: string | null;
  timezone: string;
  recitation_day: number;
  memorization_direction: MemorizationDirection;
  old: OrdinalRange[];
  baseline: OrdinalRange[];
  activities: ActivityRow[];
  corrections?: Correction[];
}
function parseRanges(value: string): OrdinalRange[] {
  return [...value.matchAll(/\[(\d+),(\d+)\)/g)].map((m) => [
    Number(m[1]),
    Number(m[2]) - 1,
  ]);
}
export const correctionsSql = `SELECT COALESCE(jsonb_agg(jsonb_build_object('direction',memorization_direction,'date',corrected_on::text,'revision',revision,'preserved',preserved_tasks,'old',old_coverage::text,'baseline',program_coverage::text) ORDER BY corrected_on),'[]'::jsonb) FROM memorization_corrections WHERE membership_id=m.id`;
export type RawCorrection = Omit<Correction, 'old' | 'baseline'> & {
  old: string;
  baseline: string;
};
export function parseCorrections(rows: RawCorrection[]) {
  return rows.map((r) => ({
    ...r,
    old: parseRanges(r.old),
    baseline: parseRanges(r.baseline),
  }));
}
@Injectable()
export class StudentActivitiesRepository {
  constructor(private readonly dataSource: DataSource) {}
  async transaction<T>(
    target: ActivityTarget,
    run: (
      context: StudentActivityContext,
      manager: EntityManager,
    ) => Promise<T>,
  ): Promise<T> {
    return this.dataSource.transaction(async (manager) =>
      run(await this.context(manager, target, true), manager),
    );
  }
  async read<T>(
    target: ActivityTarget,
    run: (
      context: StudentActivityContext,
      manager: EntityManager,
    ) => Promise<T> | T,
  ): Promise<T> {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) =>
      run(await this.context(manager, target, false), manager),
    );
  }
  private async context(
    manager: EntityManager,
    target: ActivityTarget,
    lock: boolean,
  ) {
    const self = typeof target === 'string';
    const [row] = await manager.query<
      Array<
        Omit<StudentActivityContext, 'old' | 'baseline' | 'activities'> & {
          old_coverage: string;
          program_coverage: string;
          lifecycle_state: string;
        }
      >
    >(
      `SELECT m.id AS membership_id,COALESCE(u.full_name,concat_ws(' ',o.first_name,o.last_name)) AS full_name,m.started_at::text,${gapsSql} AS gaps,m.advanced_through::text,u.timezone,g.recitation_day,g.lifecycle_state,
         o.memorization_direction,o.old_coverage::text,o.program_coverage::text
         FROM memberships m JOIN users u ON u.id=m.user_id JOIN groups g ON g.id=m.group_id
         JOIN onboarding_registrations o ON o.membership_id=m.id
         WHERE m.state='Active' AND ${
           self
             ? 'm.user_id=$1'
             : `m.id=$1 AND u.role='Student' AND ($2::text='Both' OR (g.gender=$2 AND u.gender=$2))`
         }
         ${lock ? 'FOR UPDATE OF m FOR SHARE OF g' : ''}`,
      self ? [target] : [target.membershipId, target.scope],
    );
    if (!row || row.lifecycle_state !== 'Active')
      throw new ForbiddenException({
        error: 'MEMBERSHIP_INACTIVE',
        message: 'عضويتك في الحلقة غير نشطة',
      });
    if (!row.memorization_direction)
      throw new ConflictException({
        error: 'MISSING_MEMORIZATION_DIRECTION',
        message: 'لم يُحدّد اتجاه الحفظ لهذا الحساب',
      });
    const activities = await manager.query<ActivityRow[]>(
      `SELECT activity_date::text AS day,memo_start,memo_end,memo_done,memo_timing,repetition_timing,tafsir_done,recent_done,rotating_done FROM student_daily_activities WHERE membership_id=$1 ORDER BY activity_date`,
      [row.membership_id],
    );
    // Read after acquiring the membership lock so concurrent saves see the latest revision.
    const [result] = await manager.query<{ snapshots: RawCorrection[] }[]>(
      `SELECT (${correctionsSql}) AS snapshots FROM memberships m WHERE m.id=$1`,
      [row.membership_id],
    );
    return {
      ...row,
      corrections: parseCorrections(result.snapshots),
      old: parseRanges(row.old_coverage),
      baseline: parseRanges(row.program_coverage),
      activities,
    };
  }
  async advance(manager: EntityManager, id: string, day: string) {
    await manager.query(
      'UPDATE memberships SET advanced_through=$2 WHERE id=$1',
      [id, day],
    );
  }
  async attendance(
    manager: EntityManager,
    membershipId: string,
    weekStart: string,
  ) {
    const [row] = await readWeeklyAttendance(
      manager,
      [membershipId],
      weekStart,
    );
    return row?.present ?? null;
  }
  async write(manager: EntityManager, id: string, row: ActivityRow) {
    await manager.query(
      `INSERT INTO student_daily_activities (membership_id,activity_date,memo_start,memo_end,memo_done,memo_timing,repetition_timing,tafsir_done,recent_done,rotating_done)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (membership_id,activity_date) DO UPDATE SET memo_start=EXCLUDED.memo_start,memo_end=EXCLUDED.memo_end,memo_done=EXCLUDED.memo_done,memo_timing=EXCLUDED.memo_timing,repetition_timing=EXCLUDED.repetition_timing,tafsir_done=EXCLUDED.tafsir_done,recent_done=EXCLUDED.recent_done,rotating_done=EXCLUDED.rotating_done`,
      [
        id,
        row.day,
        row.memo_start,
        row.memo_end,
        row.memo_done,
        row.memo_timing,
        row.repetition_timing,
        row.tafsir_done,
        row.recent_done,
        row.rotating_done,
      ],
    );
  }
  async saveCorrection(
    manager: EntityManager,
    id: string,
    date: string,
    old: OrdinalRange[],
    program: OrdinalRange[],
    preserved: Correction['preserved'],
    direction: Correction['direction'],
  ) {
    const encode = (ranges: OrdinalRange[]) =>
      '{' +
      ranges.map(([a, b]) => '[' + a + ',' + (b + 1) + ')').join(',') +
      '}';
    await manager.query(
      `INSERT INTO memorization_corrections(membership_id,corrected_on,revision,old_coverage,program_coverage,preserved_tasks,memorization_direction)
    VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(membership_id,corrected_on) DO UPDATE SET
    revision=excluded.revision,old_coverage=excluded.old_coverage,program_coverage=excluded.program_coverage,preserved_tasks=excluded.preserved_tasks,memorization_direction=excluded.memorization_direction`,
      [id, date, uuidv7(), encode(old), encode(program), preserved, direction],
    );
  }
  // Keep the existing coverage projection coherent for staff and other readers.
  async syncCoverage(
    manager: EntityManager,
    id: string,
    ranges: readonly OrdinalRange[],
    completed: number,
    last: number | null,
  ) {
    const [coverage] = await manager.query<Array<{ id: string }>>(
      'SELECT id FROM memorization_coverage WHERE membership_id=$1 AND deleted_at IS NULL FOR UPDATE',
      [id],
    );
    if (!coverage) throw new Error('Missing membership coverage');
    await manager.query('DELETE FROM coverage_intervals WHERE coverage_id=$1', [
      coverage.id,
    ]);
    for (const [start, end] of ranges)
      await manager.query(
        'INSERT INTO coverage_intervals (id,coverage_id,start_ordinal,end_ordinal) VALUES($1,$2,$3,$4)',
        [uuidv7(), coverage.id, start, end],
      );
    await manager.query(
      'UPDATE memorization_coverage SET ahzab_completed=$2,last_memorized_ordinal=$3,updated_at=now() WHERE id=$1',
      [coverage.id, completed, last],
    );
  }
}
