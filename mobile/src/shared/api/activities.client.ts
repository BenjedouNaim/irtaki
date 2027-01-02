import { apiClient } from './client';
import type { MemorizationRange } from './onboarding.client';
export type ActivityKind = 'memorization' | 'recent' | 'rotating';
export type SessionKind = 'memorization' | 'repetition';
export const REQUIRED_REPETITIONS = 50;

export interface SessionTiming {
  started_at: string;
  ended_at: string;
  duration_seconds: number;
}

export interface ActivitySession {
  completed: boolean;
  timing: SessionTiming | null;
}
export interface RevisionPortion {
  ranges: MemorizationRange[];
  pages: number;
}
export interface MemorizationPortion extends MemorizationRange {
  max_end_ayah: number;
  /** Estimates for consecutive end ayahs starting at from.ayah, supplied for today's editable range. */
  page_estimates?: number[];
  hifdh: ActivitySession;
  repetition: ActivitySession | null;
  /** Earlier API deployments omit the optional task. */
  tafsir?: { completed: boolean };
  completed: boolean;
}
export interface EditableCoverage {
  memorization_direction?: 'forward' | 'reverse';
  date?: string;
  old: { start_ordinal: number; end_ordinal: number }[];
  program: EditableCoverage['old'];
  revision: string;
}
export const correctCoverage = (change: EditableCoverage) =>
  apiClient.patch<{ progress: StudentActivities['progress'] }>(
    '/me/activities/coverage',
    change,
  );
export interface SupervisedCoverage {
  date: string;
  timezone: string;
  full_name: string;
  coverage: EditableCoverage;
}
export const getSupervisedCoverage = (membershipId: string, date: string) =>
  apiClient.get<SupervisedCoverage>(
    `/memberships/${membershipId}/activities/coverage`,
    { params: { date } },
  );
export const correctSupervisedCoverage = (
  membershipId: string,
  change: EditableCoverage,
) =>
  apiClient.patch<{ progress: StudentActivities['progress'] }>(
    `/memberships/${membershipId}/activities/coverage`,
    change,
  );
export interface StudentActivities {
  coverage?: EditableCoverage;
  date: string;
  timezone: string;
  recitation: boolean;
  memorization: MemorizationPortion | null;
  recent: RevisionPortion & { completed: boolean };
  rotating: RevisionPortion & { completed: boolean };
  cycle: {
    start_date: string;
    day: number;
    length: number;
    ahzabs: number;
    pages: number;
    portions: RevisionPortion[];
  };
  progress: {
    oldComplete: number;
    programComplete: number;
    totalComplete: number;
    grid: {
      number: number;
      old: number;
      program: number;
      spans: { kind: 'old' | 'program'; start: number; end: number }[];
    }[];
  };
}
export type DayActivity = Pick<
  StudentActivities,
  'date' | 'recitation' | 'memorization' | 'recent' | 'rotating'
>;
export type WeeklyCount = { completed: number; expected: number };
export interface ActivityWeekSummary {
  counts: Record<ActivityKind, WeeklyCount>;
  memorized_pages: number;
  reviewed_pages?: { recent: number; rotating: number };
}
export interface ActivityWeek {
  archived_on?: string;
  today: string;
  timezone: string;
  week_start: string;
  week_end: string;
  week_offset: number;
  has_previous: boolean;
  summary?: ActivityWeekSummary;
  attendance?: boolean | null;
  days: { date: string; activity: DayActivity | null }[];
}
export interface StudentActivityWeek extends ActivityWeek {
  attendance: boolean | null;
}
export interface ActivityChange {
  surah?: number;
  start_ayah?: number;
  date: string;
  activity: ActivityKind | SessionKind | 'tafsir' | 'advance';
  timing?: SessionTiming;
  repetitions?: number;
  completed?: boolean;
  end_ayah?: number;
}
export const getStudentActivities = (date?: string) =>
  apiClient.get<StudentActivities>('/me/activities', { params: { date } });
export const getStudentActivityWeek = (offset: number) =>
  apiClient.get<StudentActivityWeek>('/me/activities/history', {
    params: { week_offset: offset },
  });
export const updateStudentActivity = (change: ActivityChange) =>
  apiClient.patch<StudentActivities>('/me/activities', change);
