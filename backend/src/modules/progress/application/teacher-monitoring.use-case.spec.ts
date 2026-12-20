import { TeacherMonitoringUseCase } from './teacher-monitoring.use-case';
import { summarizeActivityWeek } from './student-activities.use-case';
import type {
  TeacherMonitoringRepository,
  MonitoringStudent,
} from '../infrastructure/teacher-monitoring.repository';
import { SURAHS_DATA } from '../../../../seed/quran/surahs.data';
import { HIZB_BOUNDARIES_DATA } from '../../../../seed/quran/hizb_boundaries.data';
const surahs = SURAHS_DATA.map((s) => ({
  number: s.number,
  nameAr: s.name_ar,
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
const student: MonitoringStudent = {
  membership_id: 'm',
  full_name: 'طالب',
  group_id: 'g',
  group_name: 'حلقة',
  attendance_by_week: { '2026-11-30': false },
  started_at: '2026-12-03',
  timezone: 'Pacific/Auckland',
  recitation_day: 7,
  memorization_direction: 'forward',
  old: [],
  baseline: [[1, 400]],
  activities: [
    {
      day: '2026-12-03',
      memo_start: 401,
      memo_end: 401,
      memo_done: true,
      memo_timing: null,
      repetition_timing: null,
      tafsir_done: false,
      recent_done: true,
      rotating_done: false,
    },
  ],
};
describe('Teacher monitoring', () => {
  const repo = { groups: jest.fn(), group: jest.fn(), student: jest.fn() };
  const useCase = new TeacherMonitoringUseCase(
    repo as unknown as TeacherMonitoringRepository,
    { findAll: () => Promise.resolve(surahs) },
    { findAll: () => Promise.resolve(hizbs) },
  );
  beforeEach(() => {
    jest.clearAllMocks();
    repo.student.mockResolvedValue(student);
    repo.group.mockResolvedValue({
      group: { id: 'g', name: 'حلقة', recitation_day: 7 },
      students: [student],
    });
  });
  it('sorts by the next recitation in Tunisia, including today first across a week boundary', async () => {
    repo.groups.mockResolvedValue([
      { id: 'sun', name: 'Sunday', recitation_day: 7, student_count: 1 },
      { id: 'wed', name: 'Wednesday', recitation_day: 3, student_count: 1 },
      { id: 'mon', name: 'Monday', recitation_day: 1, student_count: 1 },
    ]);
    const result = await useCase.home('t', new Date('2026-12-06T23:30:00Z'));
    expect(result.groups.map((g) => g.id)).toEqual(['mon', 'wed', 'sun']);
  });
  it('reconstructs a previous week with exact edited memo and excludes dates before onboarding and recitation memorization', async () => {
    const result = await useCase.student(
      't',
      'm',
      1,
      new Date('2026-12-07T10:00:00Z'),
    );
    expect(result.week_start).toBe('2026-11-30');
    expect(result.week_end).toBe('2026-12-06');
    expect(result.has_previous).toBe(false);
    expect(result.days.slice(0, 3).every((d) => d.activity === null)).toBe(
      true,
    );
    expect(result.days[3].activity?.memorization).toMatchObject({
      completed: true,
      hifdh: { completed: true, timing: null },
      repetition: null,
    });
    expect(result.days[3].activity?.memorization?.from).toEqual(
      result.days[3].activity?.memorization?.to,
    );
    expect(result.days[6].activity?.memorization).toBeNull();
    expect(result.days[6].activity?.recent.ranges.length).toBeGreaterThan(0);
    expect(result.attendance).toBe(false);
    expect(result.summary.counts.memorization).toEqual({
      completed: 1,
      expected: 3,
    });
    expect(result.summary.memorized_pages).toBeGreaterThan(0);
    await expect(
      useCase.student('t', 'm', 2, new Date('2026-12-07T10:00:00Z')),
    ).rejects.toHaveProperty('status', 422);
  });
  it('counts only assigned elapsed activities in the current Tunisia week', async () => {
    const result = await useCase.group(
      't',
      'g',
      0,
      new Date('2026-12-06T22:00:00Z'),
    );
    expect(result.today).toBe('2026-12-06');
    expect(result.students[0].counts.memorization).toEqual({
      completed: 1,
      expected: 3,
    });
    expect(result.students[0].counts.recent).toEqual({
      completed: 1,
      expected: 4,
    });
    const current = await useCase.student(
      't',
      'm',
      0,
      new Date('2026-12-07T10:00:00Z'),
    );
    expect(current.days[0].activity).not.toBeNull();
    expect(current.days.slice(1).every((d) => d.activity === null)).toBe(true);
  });
  it('adds pages again when a recent revision portion is completed on another day', async () => {
    const week = await useCase.student(
      't',
      'm',
      1,
      new Date('2026-12-07T10:00:00Z'),
    );
    const original = week.days[3];
    if (!original.activity)
      throw new Error('Expected the completed revision day');
    const repeated = {
      date: '2026-12-04',
      activity: { ...original.activity, date: '2026-12-04' },
    };
    const summary = summarizeActivityWeek(
      student,
      [original, repeated],
      surahs,
    );
    expect(summary.reviewed_pages.recent).toBeCloseTo(
      2 * week.summary.reviewed_pages.recent,
    );
    expect(summary.reviewed_pages.rotating).toBe(0);
  });
});
