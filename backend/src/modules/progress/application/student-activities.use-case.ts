import { isDeepStrictEqual } from 'node:util';
import {
  validatedCoverage,
  creditAfterCorrection,
  type Selection,
  type Correction,
  type PreservedTasks,
} from '../domain/memorization-correction';
import {
  ConflictException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AyahPosition } from '../domain/ayah-position';
import {
  REQUIRED_REPETITIONS,
  validSessionTiming,
  type SessionTiming,
} from '../domain/session-timing';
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
  ayahPageWeight,
  compactRanges,
  dayNumber,
  expandRanges,
  MemorizedDay,
  OrdinalRange,
  pagesOf,
  planStudentDays,
  memorizationAt,
} from '../domain/student-activity-plan';
import {
  ActivityRow,
  type ActivityTarget,
  StudentActivitiesRepository,
  StudentActivityContext,
} from '../infrastructure/student-activities.repository';
import {
  addDays,
  localDateInTimezone,
  isoDayOfWeek,
} from '../../../shared/calendar/local-date';
import { reportingWeekContaining } from '../../../shared/calendar/reporting-week';

export const CENTER_TIMEZONE = 'Africa/Tunis';
type HistoryContext = Omit<StudentActivityContext, 'memorization_direction'> & {
  memorization_direction:
    StudentActivityContext['memorization_direction'] | null;
};

export const STUDENT_ACTIVITY_KINDS = [
  'memorization',
  'repetition',
  'tafsir',
  'recent',
  'rotating',
  'advance',
] as const;

export interface ActivityChange {
  date: string;
  activity: (typeof STUDENT_ACTIVITY_KINDS)[number];
  completed?: boolean;
  end_ayah?: number;
  surah?: number;
  start_ayah?: number;
  timing?: SessionTiming;
  repetitions?: number;
}
function invalid(message: string): never {
  throw new UnprocessableEntityException({
    error: 'VALIDATION_ERROR',
    message,
  });
}
function completedHistory(
  context: Pick<StudentActivityContext, 'activities'> & {
    correction?: Correction;
  },
): MemorizedDay[] {
  const history: MemorizedDay[] = [];
  for (const a of context.activities) {
    if (!a.memo_done || a.memo_start === null || a.memo_end === null) continue;
    const correction = context.correction;
    const range: OrdinalRange = [a.memo_start, a.memo_end];
    if (correction?.date === a.day) {
      // Credit present at save time is already represented by the corrected sets.
      if (correction.preserved?.credited) continue;
      const old = new Set(expandRanges(correction.old));
      for (const part of compactRanges(
        expandRanges([range]).filter((n) => !old.has(n)),
      ))
        history.push({ day: a.day, range: part });
    } else history.push({ day: a.day, range });
  }
  return history;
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
    memo_timing: null,
    repetition_timing: null,
    tafsir_done: false,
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
type CoverageContext = Pick<
  StudentActivityContext,
  'old' | 'baseline' | 'activities' | 'corrections'
>;
function sinceCorrection<T extends CoverageContext>(
  context: T,
  snapshot?: Correction,
) {
  if (!snapshot) return context;
  return {
    ...context,
    old: snapshot.old,
    baseline: snapshot.baseline,
    activities: context.activities.filter(
      (a) =>
        a.day > snapshot.date ||
        (a.day === snapshot.date && snapshot.preserved != null),
    ),
    started_at: snapshot.preserved ? snapshot.date : addDays(snapshot.date, 1),
    correction: snapshot,
  };
}
function currentCoverage(context: CoverageContext, today: string) {
  const snapshot = context.corrections?.filter((c) => c.date <= today).at(-1);
  const active = sinceCorrection(context, snapshot);
  return { old: active.old, program: programCoverage(active, today) };
}
function editableCoverage(context: StudentActivityContext, today: string) {
  const { old, program } = currentCoverage(context, today);
  const intervals = (r: OrdinalRange[]) =>
    r.map(([start_ordinal, end_ordinal]) => ({ start_ordinal, end_ordinal }));
  const last = completedHistory(context).at(-1);
  return {
    memorization_direction:
      context.corrections?.filter((c) => c.date <= today).at(-1)?.direction ??
      context.memorization_direction,
    old: intervals(old),
    program: intervals(program),
    revision: [
      context.membership_id,
      today,
      context.corrections?.at(-1)?.revision,
      last?.day,
      last?.range.join('-'),
    ].join(':'),
  };
}
export function progress(
  context: CoverageContext,
  hizbs: HizbBoundaryRecord[],
  today: string,
) {
  const current = currentCoverage(context, today);
  const old = new Set(expandRanges(current.old)),
    program = new Set(expandRanges(current.program));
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
  // Legacy corrections only took effect on the following day.
  // Split a week at each correction so prior assignments and carry-over stay isolated.
  const batches: { snapshot?: Correction; dates: string[] }[] = [];
  for (const date of dates) {
    const snapshot = context.corrections
      ?.filter((c) => c.date < date || (c.date === date && c.preserved != null))
      .at(-1);
    const batch = batches.at(-1);
    if (batch && batch.snapshot === snapshot) batch.dates.push(date);
    else batches.push({ snapshot, dates: [date] });
  }
  return batches.flatMap((b) =>
    planPeriod(sinceCorrection(context, b.snapshot), b.dates, surahs, hizbs),
  );
}
function planPeriod(
  context: StudentActivityContext & { correction?: Correction },
  dates: readonly string[],
  surahs: SurahRecord[],
  hizbs: HizbBoundaryRecord[],
) {
  const history = completedHistory(context);
  const plans = planStudentDays(
    {
      startDate: context.started_at,
      old: context.old,
      baseline: context.baseline,
      history,
      surahs,
      hizbs,
      direction:
        context.correction?.direction ?? context.memorization_direction,
    },
    dates,
  );
  let activityIndex = 0;
  let previousRange: ActivityRow | undefined;
  return plans.map((plan, i) => {
    const date = dates[i];
    const recitation = isoDayOfWeek(date) === context.recitation_day;
    const preserved =
      context.correction?.date === date ? context.correction.preserved : null;
    let memo = recitation ? null : (preserved?.memo ?? plan.memorization);
    while (
      activityIndex < context.activities.length &&
      context.activities[activityIndex].day < date
    ) {
      const previous = context.activities[activityIndex++];
      if (previous.memo_start !== null) previousRange = previous;
    }
    const saved = context.activities[activityIndex];
    const row = saved?.day === date ? { ...saved } : emptyRow(date);
    // Carry the unfinished range, including an edited endpoint, into the next
    // memorization day. The two completion records belong to the current day.
    if (preserved?.recent && row.recent_done) plan.recent = preserved.recent;
    if (preserved?.rotating && row.rotating_done)
      plan.rotating = preserved.rotating;
    const assigned =
      row.memo_start !== null
        ? row
        : previousRange?.memo_done
          ? undefined
          : previousRange;
    // History and unfinished assignments must use the actual selection, not
    // the automatic suggestion. Today's credit must not block its own range.
    if (
      !recitation &&
      !preserved?.memo &&
      assigned?.memo_start &&
      assigned.memo_start !== memo?.start
    ) {
      const known = new Set(
        expandRanges([
          ...context.old,
          ...context.baseline,
          ...history.filter((h) => h.day < date).map((h) => h.range),
        ]),
      );
      memo = memorizationAt(assigned.memo_start, surahs, known) ?? memo;
    }
    const carriedEnd =
      memo && assigned?.memo_start === memo.start ? assigned.memo_end : null;
    return {
      plan,
      recitation,
      memo,
      row,
      assignedEnd: carriedEnd ?? memo?.end,
    };
  });
}
function planForDate(
  context: StudentActivityContext,
  date: string,
  surahs: SurahRecord[],
  hizbs: HizbBoundaryRecord[],
) {
  const result = planForDates(context, [date], surahs, hizbs)[0];
  const correction = context.corrections?.at(-1);
  if (result.memo && correction?.date === date && correction.preserved?.memo) {
    // Corrections can introduce a new boundary for future endpoint edits.
    // Keep the historical portion and its recorded times untouched.
    const end = result.row.memo_end ?? result.memo.end;
    const maxEnd = [...correction.old, ...correction.baseline].reduce(
      (limit, [start, last]) =>
        last > end ? Math.min(limit, Math.max(start - 1, end)) : limit,
      result.memo.maxEnd,
    );
    result.memo = { ...result.memo, maxEnd };
  }
  return result;
}
export function describeDay(
  date: string,
  calculated: ReturnType<typeof planForDate>,
  surahs: SurahRecord[],
) {
  const { plan, recitation, memo, row, assignedEnd } = calculated;
  return {
    date,
    recitation,
    memorization: memo
      ? {
          from: position(memo.start, surahs),
          to: position(row.memo_end ?? assignedEnd ?? memo.end, surahs),
          max_end_ayah: position(memo.maxEnd, surahs).ayah,
          completed: row.memo_done,
          hifdh: {
            completed: row.memo_done || row.memo_timing !== null,
            timing: row.memo_timing,
          },
          repetition:
            row.memo_done && row.memo_timing === null
              ? null
              : {
                  completed: row.repetition_timing !== null,
                  timing: row.repetition_timing,
                },
          tafsir: { completed: row.tafsir_done },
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

export function describeActivityDays(
  student: HistoryContext,
  weekStart: string,
  today: string,
  surahs: SurahRecord[],
  hizbs: HizbBoundaryRecord[],
) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const direction = student.memorization_direction;
  if (!direction) return dates.map((date) => ({ date, activity: null }));
  const eligibleDates = dates.filter(
    (date) =>
      date >= student.started_at &&
      date <= today &&
      !student.gaps?.some(([a, b]) => a <= date && date < b),
  );
  const plans = planForDates(
    { ...student, memorization_direction: direction },
    eligibleDates,
    surahs,
    hizbs,
  );
  const activities = new Map(
    eligibleDates.map((date, i) => [date, describeDay(date, plans[i], surahs)]),
  );
  return dates.map((date) => ({
    date,
    activity: activities.get(date) ?? null,
  }));
}

const weeklyKinds = ['memorization', 'recent', 'rotating'] as const;

export function countWeek(
  days: readonly { activity: ReturnType<typeof describeDay> | null }[],
) {
  const counts = {
    memorization: { completed: 0, expected: 0 },
    recent: { completed: 0, expected: 0 },
    rotating: { completed: 0, expected: 0 },
  };
  for (const { activity } of days) {
    if (!activity) continue;
    for (const kind of weeklyKinds) {
      const assigned =
        kind === 'memorization'
          ? activity.memorization !== null
          : activity[kind].ranges.length > 0;
      if (!assigned) continue;
      counts[kind].expected++;
      if (activity[kind]?.completed) counts[kind].completed++;
    }
  }
  return counts;
}

export function summarizeActivityWeek(
  student: Pick<StudentActivityContext, 'activities'>,
  days: ReturnType<typeof describeActivityDays>,
  surahs: SurahRecord[],
) {
  const creditedDays = new Set(
    days
      .filter(({ activity }) => activity?.memorization?.completed)
      .map(({ date }) => date),
  );
  const creditedRanges = completedHistory(student)
    .filter(({ day }) => creditedDays.has(day))
    .map(({ range }) => range);
  const reviewedPages = { recent: 0, rotating: 0 };
  for (const { activity } of days) {
    for (const kind of ['recent', 'rotating'] as const) {
      const portion = activity?.[kind];
      if (!portion?.completed) continue;
      reviewedPages[kind] += pagesOf(
        portion.ranges.map(({ from, to }) => [
          AyahPosition.fromSurahAyah(from.surah, from.ayah, surahs).ordinal,
          AyahPosition.fromSurahAyah(to.surah, to.ayah, surahs).ordinal,
        ]),
      );
    }
  }
  return {
    counts: countWeek(days),
    memorized_pages: pagesOf(creditedRanges),
    reviewed_pages: reviewedPages,
  };
}

function pageEstimatesForEndpoints(start: number, maxEnd: number) {
  let pages = 0;
  return Array.from({ length: maxEnd - start + 1 }, (_, index) => {
    pages += ayahPageWeight(start + index);
    return pages;
  });
}

export function selectActivityWeek(
  student: Pick<HistoryContext, 'recitation_day' | 'started_at'>,
  centerToday: string,
  offset: number,
) {
  const current = reportingWeekContaining(centerToday, student.recitation_day);
  const first = reportingWeekContaining(
    student.started_at,
    student.recitation_day,
  );
  const maxOffset = Math.max(
    0,
    (dayNumber(current.weekStart) - dayNumber(first.weekStart)) / 7,
  );
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > maxOffset)
    invalid('الأسبوع المحدد غير صالح');
  return {
    week_start: addDays(current.weekStart, -7 * offset),
    week_end: addDays(current.weekEnd, -7 * offset),
    week_offset: offset,
    has_previous: offset < maxOffset,
  };
}

// A timezone change can move the local calendar back across midnight.
function ensureDayOpen(context: StudentActivityContext, day: string) {
  if (context.advanced_through && day <= context.advanced_through)
    invalid('تمّ الانتقال إلى الورد التالي');
}

function previousDayAvailable(
  context: StudentActivityContext,
  calendarDate: string,
) {
  const yesterday = addDays(calendarDate, -1);
  // The client owns the deadline. Never replan yesterday under already recorded work today.
  return (
    yesterday >= context.started_at &&
    !context.gaps?.some(([a, b]) => a <= yesterday && yesterday < b) &&
    (!context.advanced_through || yesterday > context.advanced_through) &&
    !context.activities.some((a) => a.day === calendarDate) &&
    !context.corrections?.some((c) => c.date === calendarDate)
  );
}
@Injectable()
export class StudentActivitiesUseCase {
  constructor(
    private readonly repository: StudentActivitiesRepository,
    @Inject(SURAH_REPOSITORY) private readonly surahs: ISurahRepository,
    @Inject(HIZB_BOUNDARY_REPOSITORY)
    private readonly hizbs: IHizbBoundaryRepository,
  ) {}
  async supervisedCoverage(
    target: Exclude<ActivityTarget, string>,
    requestedDate?: string,
    now = new Date(),
  ) {
    return this.repository.read(target, (context) => {
      const calendarDate = localDateInTimezone(now, context.timezone);
      const date =
        requestedDate === addDays(calendarDate, -1) &&
        previousDayAvailable(context, calendarDate)
          ? requestedDate
          : calendarDate;
      return {
        date,
        timezone: context.timezone,
        full_name: context.full_name,
        coverage: editableCoverage(context, date),
      };
    });
  }
  async correct(
    target: ActivityTarget,
    change: {
      old: Selection[];
      program: Selection[];
      memorization_direction?: StudentActivityContext['memorization_direction'];
      revision: string;
      date?: string;
    },
    now = new Date(),
  ) {
    const coverage = validatedCoverage(change.old, change.program);
    if (!coverage) invalid('تحقّق من حدود المقاطع وعدم تداخلها');
    const [hizbs, surahs] = await Promise.all([
      this.hizbs.findAll(),
      this.surahs.findAll(),
    ]);
    return this.repository.transaction(target, async (context, manager) => {
      const calendarDate = localDateInTimezone(now, context.timezone);
      const today = change.date ?? calendarDate;
      ensureDayOpen(context, today);
      if (
        today !== calendarDate &&
        (today !== addDays(calendarDate, -1) ||
          !previousDayAvailable(context, calendarDate))
      )
        invalid('لا يمكن تعديل هذا الورد');
      const editable = editableCoverage(context, today);
      if (
        change.revision !== editable.revision ||
        (context.corrections?.at(-1)?.date ?? '') > today
      )
        throw new ConflictException({
          error: 'STALE_COVERAGE',
          message: 'تغيّر المحفوظ. أعد فتح التعديل وحاول مجددا.',
        });
      const current = currentCoverage(context, today);
      const direction =
        change.memorization_direction ?? editable.memorization_direction;
      const sameCoverage =
        isDeepStrictEqual(current.old, coverage.old) &&
        isDeepStrictEqual(current.program, coverage.baseline);
      if (sameCoverage && direction === editable.memorization_direction)
        return { progress: progress(context, hizbs, today) };
      const { row, plan, memo, assignedEnd } = planForDate(
        context,
        today,
        surahs,
        hizbs,
      );
      const preserved: PreservedTasks = {};
      if (row.recent_done) preserved.recent = plan.recent;
      if (row.rotating_done) preserved.rotating = plan.rotating;
      if (memo && (row.memo_done || row.memo_timing || row.tafsir_done)) {
        preserved.memo = {
          ...memo,
          end: row.memo_end ?? assignedEnd ?? memo.end,
        };
        preserved.credited = row.memo_done;
      } else if (row.memo_end !== null) {
        // An unfinished custom endpoint belongs to the old assignment.
        await this.repository.write(manager, context.membership_id, {
          ...row,
          memo_start: null,
          memo_end: null,
        });
      }
      await this.repository.saveCorrection(
        manager,
        context.membership_id,
        today,
        coverage.old,
        coverage.baseline,
        preserved,
        direction,
      );
      const grid = progress({ ...coverage, activities: [] }, hizbs, today);
      if (sameCoverage) return { progress: grid };
      await this.repository.syncCoverage(
        manager,
        context.membership_id,
        coverage.baseline,
        grid.programComplete,
        null,
      );
      return { progress: grid };
    });
  }
  async history(userId: string, offset: number, now = new Date()) {
    const [surahs, hizbs] = await Promise.all([
      this.surahs.findAll(),
      this.hizbs.findAll(),
    ]);
    return this.repository.read(userId, async (student, manager) => {
      const today = localDateInTimezone(now, student.timezone);
      const week = selectActivityWeek(
        student,
        localDateInTimezone(now, CENTER_TIMEZONE),
        offset,
      );
      const days = describeActivityDays(
        student,
        week.week_start,
        today,
        surahs,
        hizbs,
      );
      return {
        ...week,
        today,
        timezone: student.timezone,
        attendance: await this.repository.attendance(
          manager,
          student.membership_id,
          week.week_start,
        ),
        days,
        summary: summarizeActivityWeek(student, days, surahs),
      };
    });
  }
  async execute(
    userId: string,
    change?: ActivityChange,
    now = new Date(),
    requestedDate?: string,
  ) {
    const [surahs, hizbs] = await Promise.all([
      this.surahs.findAll(),
      this.hizbs.findAll(),
    ]);
    return this.repository.transaction(userId, async (context, manager) => {
      const calendarDate = localDateInTimezone(now, context.timezone);
      const yesterday = addDays(calendarDate, -1);
      const previousAvailable = previousDayAvailable(context, calendarDate);
      const target = change?.date ?? requestedDate;
      if (
        change &&
        target !== calendarDate &&
        !(target === yesterday && previousAvailable)
      )
        invalid('لا يمكن تعديل هذا الورد');
      let today =
        target === yesterday && previousAvailable ? yesterday : calendarDate;
      if (change) ensureDayOpen(context, today);
      const custom =
        change?.surah !== undefined || change?.start_ayah !== undefined;
      if (
        custom &&
        (change?.activity !== 'memorization' ||
          change.surah === undefined ||
          change.start_ayah === undefined ||
          change.end_ayah === undefined ||
          change.timing !== undefined)
      )
        invalid('حدّد السورة وآية البداية والنهاية');
      if (change?.activity === 'advance') {
        if (
          today !== yesterday ||
          change.completed !== undefined ||
          change.timing !== undefined ||
          change.end_ayah !== undefined ||
          change.repetitions !== undefined
        )
          invalid('لا يمكن الانتقال إلى الورد التالي');
        const previous = planForDate(context, yesterday, surahs, hizbs);
        if (
          (previous.memo && !previous.row.memo_done) ||
          (previous.plan.recent.length && !previous.row.recent_done) ||
          (previous.plan.rotating.length && !previous.row.rotating_done)
        )
          invalid('أتمّ المهام المطلوبة قبل الانتقال');
        await this.repository.advance(
          manager,
          context.membership_id,
          yesterday,
        );
        today = calendarDate;
      }
      let calculated = planForDate(context, today, surahs, hizbs);
      const { plan, row, assignedEnd } = calculated;
      let memo = calculated.memo;
      if (change && change.activity !== 'advance') {
        const previousCredit = row.memo_done;
        const previousEnd = row.memo_end;
        if (
          change.activity === 'memorization' ||
          change.activity === 'repetition'
        ) {
          if (!memo) invalid('لا يوجد ورد حفظ اليوم');
          if (change.completed !== undefined)
            invalid('حدّث التطبيق لتسجيل الحفظ والتكرار');
          const timing = change.timing;
          if (change.activity === 'memorization') {
            if (
              change.repetitions !== undefined ||
              (!timing && change.end_ayah === undefined)
            )
              invalid('التعديل غير صالح');
            if (timing && !row.memo_timing && !row.memo_done) {
              if (!validSessionTiming(timing, today, context.timezone, now))
                invalid('أدخل وقتًا صالحًا للبدء والانتهاء');
              row.memo_timing = timing;
            }
          } else {
            if (
              change.end_ayah !== undefined ||
              !timing ||
              change.repetitions !== REQUIRED_REPETITIONS
            )
              invalid('أكمل 50 تكرارًا في مجلس واحد');
            if (!row.repetition_timing) {
              if (!row.memo_timing || row.memo_done)
                invalid('أتمّ الحفظ أولًا');
              if (!validSessionTiming(timing, today, context.timezone, now))
                invalid('أدخل وقتًا صالحًا للبدء والانتهاء');
              row.repetition_timing = timing;
              row.memo_done = true;
            }
          }

          if (custom) {
            if (row.memo_done || row.memo_timing)
              invalid('لا يمكن تغيير بداية المقطع بعد إتمام الحفظ');
            const chapter = surahs.find((s) => s.number === change.surah);
            const first = change.start_ayah;
            if (!chapter || !first || first < 1 || first > chapter.ayahCount)
              invalid('آية البداية غير صالحة');
            const current = currentCoverage(context, today);
            const selected = memorizationAt(
              chapter.ordinalOffset + first,
              surahs,
              new Set(expandRanges([...current.old, ...current.program])),
            );
            if (
              !selected ||
              change.end_ayah === undefined ||
              change.end_ayah < first ||
              chapter.ordinalOffset + change.end_ayah > selected.maxEnd
            )
              invalid('اختر مقطعًا غير محفوظ من سورة واحدة');
            memo = selected;
            calculated.memo = selected;
            const correction = context.corrections?.at(-1);
            if (correction?.date === today && correction.preserved?.memo) {
              correction.preserved.memo = selected;
              await this.repository.saveCorrection(
                manager,
                context.membership_id,
                today,
                correction.old,
                correction.baseline,
                correction.preserved,
                correction.direction,
              );
            }
          }
          const start = position(memo.start, surahs);
          const end =
            change.end_ayah === undefined
              ? (row.memo_end ?? assignedEnd ?? memo.end)
              : memo.start + change.end_ayah - start.ayah;
          if (end < memo.start || end > memo.maxEnd)
            invalid('مقطع الحفظ غير صالح');
          row.memo_start = memo.start;
          row.memo_end = end;
        } else {
          if (
            change.completed === undefined ||
            change.end_ayah !== undefined ||
            change.timing !== undefined ||
            change.repetitions !== undefined
          )
            invalid('التعديل غير صالح');
          if (change.activity === 'tafsir') {
            if (!memo) invalid('لا يوجد ورد تفسير اليوم');
            row.tafsir_done = change.completed;
          } else {
            if (plan[change.activity].length === 0)
              invalid('لا يوجد ورد مراجعة اليوم');
            if (change.activity === 'recent')
              row.recent_done = change.completed;
            else row.rotating_done = change.completed;
          }
        }
        await this.repository.write(manager, context.membership_id, row);
        context.activities = context.activities
          .filter((a) => a.day !== today)
          .concat(row)
          .sort((a, b) => a.day.localeCompare(b.day));
        const correction = context.corrections?.at(-1);
        if (
          correction?.date === today &&
          correction.preserved &&
          (change.activity === 'recent' || change.activity === 'rotating') &&
          !change.completed &&
          correction.preserved[change.activity]
        ) {
          // Once unchecked, any future completion applies to the new portion.
          delete correction.preserved[change.activity];
          await this.repository.saveCorrection(
            manager,
            context.membership_id,
            today,
            correction.old,
            correction.baseline,
            correction.preserved,
            correction.direction,
          );
          calculated = planForDate(context, today, surahs, hizbs);
        }
        if (
          row.memo_done &&
          (!previousCredit || previousEnd !== row.memo_end)
        ) {
          const snapshot = context.corrections?.at(-1);
          if (
            snapshot?.date === today &&
            (!snapshot.preserved || snapshot.preserved.credited) &&
            row.memo_start !== null &&
            row.memo_end !== null
          ) {
            snapshot.baseline = creditAfterCorrection(
              snapshot,
              [row.memo_start, row.memo_end],
              previousCredit ? previousEnd : null,
            );
            await this.repository.saveCorrection(
              manager,
              context.membership_id,
              today,
              snapshot.old,
              snapshot.baseline,
              snapshot.preserved,
              snapshot.direction,
            );
          }
          const ranges = currentCoverage(context, today).program;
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
      const day = describeDay(today, calculated, surahs);
      return {
        ...day,
        memorization:
          day.memorization && memo
            ? {
                ...day.memorization,
                page_estimates: pageEstimatesForEndpoints(
                  memo.start,
                  memo.maxEnd,
                ),
              }
            : null,
        timezone: context.timezone,
        cycle: {
          start_date: plan.cycle.startDate,
          day: plan.cycle.day,
          length: plan.cycle.length,
          ahzabs: Math.round(plan.cycle.ahzabs * 10) / 10,
          pages: Math.round(plan.cycle.pages * 10) / 10,
          portions: plan.cycle.portions.map((p) => describeRanges(p, surahs)),
        },
        coverage: editableCoverage(context, today),
        progress: progress(context, hizbs, today),
      };
    });
  }
}
