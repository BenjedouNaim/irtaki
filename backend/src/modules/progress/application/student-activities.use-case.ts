import {
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AyahPosition } from '../domain/ayah-position';
import {
  type ISurahRepository,
  SURAH_REPOSITORY,
  type SurahRecord,
} from '../domain/surah.repository.interface';
import {
  HIZB_BOUNDARY_REPOSITORY,
  type IHizbBoundaryRepository,
  type HizbBoundaryRecord,
} from '../domain/hizb-boundary.repository.interface';
import {
  compactRanges,
  expandRanges,
  MemorizedDay,
  OrdinalRange,
  pagesOf,
  planStudentDays,
} from '../domain/student-activity-plan';
import {
  ActivityRow,
  StudentActivitiesRepository,
  StudentActivityContext,
} from '../infrastructure/student-activities.repository';
import {
  localDateInTimezone,
  isoDayOfWeek,
} from '../../reports/domain/local-date';

export interface ActivityChange {
  date: string;
  activity: 'memorization' | 'recent' | 'rotating';
  completed?: boolean;
  end_ayah?: number;
}
function invalid(message: string): never {
  throw new UnprocessableEntityException({
    error: 'VALIDATION_ERROR',
    message,
  });
}
function completedHistory(
  context: Pick<StudentActivityContext, 'activities'>,
): MemorizedDay[] {
  return context.activities
    .filter((a) => a.memo_done && a.memo_start !== null && a.memo_end !== null)
    .map((a) => ({ day: a.day, range: [a.memo_start!, a.memo_end!] }));
}
function programCoverage(
  context: Pick<StudentActivityContext, 'baseline' | 'activities'>,
  today: string,
) {
  return compactRanges([
    ...expandRanges(context.baseline),
    ...completedHistory(context)
      .filter((a) => a.day <= today)
      .flatMap((a) => expandRanges([a.range])),
  ]);
}
function emptyRow(today: string): ActivityRow {
  return {
    day: today,
    memo_start: null,
    memo_end: null,
    memo_done: false,
    recent_done: false,
    rotating_done: false,
  };
}
function position(ordinal: number, surahs: SurahRecord[]) {
  const p = AyahPosition.fromOrdinal(ordinal, surahs);
  return { surah: p.surah, ayah: p.ayah };
}
function describeRanges(
  ranges: readonly OrdinalRange[],
  surahs: SurahRecord[],
) {
  return {
    ranges: ranges.map(([start, end]) => ({
      from: position(start, surahs),
      to: position(end, surahs),
    })),
    pages: Math.round(pagesOf(ranges) * 10) / 10,
  };
}
export function progress(
  context: Pick<StudentActivityContext, 'old' | 'baseline' | 'activities'>,
  hizbs: HizbBoundaryRecord[],
  today: string,
) {
  const old = new Set(expandRanges(context.old)),
    program = new Set(expandRanges(programCoverage(context, today)));
  let oldComplete = 0,
    programComplete = 0,
    totalComplete = 0;
  const grid = hizbs.map((h) => {
    const count = h.endOrdinal - h.startOrdinal + 1;
    let o = 0,
      p = 0;
    const spans: { kind: 'old' | 'program'; start: number; end: number }[] = [];
    for (let n = h.startOrdinal; n <= h.endOrdinal; n++) {
      const kind = old.has(n) ? 'old' : program.has(n) ? 'program' : null;
      if (kind === 'old') o++;
      if (kind === 'program') p++;
      if (kind) {
        const last = spans.at(-1);
        const index = n - h.startOrdinal;
        if (last?.kind === kind && last.end === index) last.end = index + 1;
        else spans.push({ kind, start: index, end: index + 1 });
      }
    }
    if (o === count) oldComplete++;
    if (p === count) programComplete++;
    if (o + p === count) totalComplete++;
    return {
      number: h.hizbNumber,
      old: o / count,
      program: p / count,
      spans: spans.map((s) => ({
        ...s,
        start: s.start / count,
        end: s.end / count,
      })),
    };
  });
  return { oldComplete, programComplete, totalComplete, grid };
}
export function planForDates(
  context: StudentActivityContext,
  dates: readonly string[],
  surahs: SurahRecord[],
  hizbs: HizbBoundaryRecord[],
) {
  const plans = planStudentDays(
    {
      startDate: context.started_at,
      old: context.old,
      baseline: context.baseline,
      history: completedHistory(context),
      surahs,
      hizbs,
      direction: context.memorization_direction,
    },
    dates,
  );
  return plans.map((plan, i) => {
    const date = dates[i];
    const recitation = isoDayOfWeek(date) === context.recitation_day;
    return {
      plan,
      recitation,
      memo: recitation ? null : plan.memorization,
      row: {
        ...(context.activities.find((a) => a.day === date) ?? emptyRow(date)),
      },
    };
  });
}
function planForDate(
  context: StudentActivityContext,
  date: string,
  surahs: SurahRecord[],
  hizbs: HizbBoundaryRecord[],
) {
  return planForDates(context, [date], surahs, hizbs)[0];
}
export function describeDay(
  date: string,
  calculated: ReturnType<typeof planForDate>,
  surahs: SurahRecord[],
) {
  const { plan, recitation, memo, row } = calculated;
  return {
    date,
    recitation,
    memorization: memo
      ? {
          from: position(memo.start, surahs),
          to: position(row.memo_end ?? memo.end, surahs),
          max_end_ayah: position(memo.maxEnd, surahs).ayah,
          completed: row.memo_done,
        }
      : null,
    recent: {
      ...describeRanges(plan.recent, surahs),
      completed: row.recent_done,
    },
    rotating: {
      ...describeRanges(plan.rotating, surahs),
      completed: row.rotating_done,
    },
  };
}
@Injectable()
export class StudentActivitiesUseCase {
  constructor(
    private readonly repository: StudentActivitiesRepository,
    @Inject(SURAH_REPOSITORY) private readonly surahs: ISurahRepository,
    @Inject(HIZB_BOUNDARY_REPOSITORY)
    private readonly hizbs: IHizbBoundaryRepository,
  ) {}
  async execute(userId: string, change?: ActivityChange, now = new Date()) {
    const [surahs, hizbs] = await Promise.all([
      this.surahs.findAll(),
      this.hizbs.findAll(),
    ]);
    return this.repository.transaction(userId, async (context, manager) => {
      const today = localDateInTimezone(now, context.timezone);
      if (change && change.date !== today)
        invalid('يمكن تعديل أنشطة اليوم فقط');
      const calculated = planForDate(context, today, surahs, hizbs);
      const { plan, memo, row } = calculated;
      if (change) {
        if (change.activity === 'memorization') {
          if (!memo) invalid('لا يوجد ورد حفظ اليوم');
          if (change.completed === undefined && change.end_ayah === undefined)
            invalid('لم يتم تحديد التعديل');
          const start = position(memo.start, surahs);
          const end =
            change.end_ayah === undefined
              ? (row.memo_end ?? memo.end)
              : memo.start + change.end_ayah - start.ayah;
          if (end < memo.start || end > memo.maxEnd)
            invalid('مقطع الحفظ غير صالح');
          row.memo_start = memo.start;
          row.memo_end = end;
          if (change.completed !== undefined) row.memo_done = change.completed;
        } else {
          if (change.completed === undefined || change.end_ayah !== undefined)
            invalid('التعديل غير صالح');
          if (
            (change.activity === 'recent' ? plan.recent : plan.rotating)
              .length === 0
          )
            invalid('لا يوجد ورد مراجعة اليوم');
          if (change.activity === 'recent') row.recent_done = change.completed;
          else row.rotating_done = change.completed;
        }
        await this.repository.write(manager, context.membership_id, row);
        context.activities = context.activities
          .filter((a) => a.day !== today)
          .concat(row)
          .sort((a, b) => a.day.localeCompare(b.day));
        if (change.activity === 'memorization') {
          const ranges = programCoverage(context, today);
          const selected = new Set(expandRanges(ranges));
          const complete = hizbs.filter((h) => {
            for (let n = h.startOrdinal; n <= h.endOrdinal; n++)
              if (!selected.has(n)) return false;
            return true;
          }).length;
          await this.repository.syncCoverage(
            manager,
            context.membership_id,
            ranges,
            complete,
            completedHistory(context)
              .filter((h) => h.day <= today)
              .at(-1)?.range[1] ?? null,
          );
        }
      }
      return {
        ...describeDay(today, calculated, surahs),
        cycle: {
          start_date: plan.cycle.startDate,
          day: plan.cycle.day,
          length: plan.cycle.length,
          ahzabs: Math.round(plan.cycle.ahzabs * 10) / 10,
          pages: Math.round(plan.cycle.pages * 10) / 10,
          portions: plan.cycle.portions.map((p) => describeRanges(p, surahs)),
        },
        progress: progress(context, hizbs, today),
      };
    });
  }
}
