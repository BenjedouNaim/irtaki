import { apiClient } from './client';
import type { MemorizationRange } from './onboarding.client';
export type ActivityKind = 'memorization' | 'recent' | 'rotating';
export interface RevisionPortion {
  ranges: MemorizationRange[];
  pages: number;
}
export interface MemorizationPortion extends MemorizationRange {
  max_end_ayah: number;
  completed: boolean;
}
export interface StudentActivities {
  date: string;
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
export interface ActivityChange {
  date: string;
  activity: ActivityKind;
  completed?: boolean;
  end_ayah?: number;
}
export const getStudentActivities = () =>
  apiClient.get<StudentActivities>('/me/activities');
export const updateStudentActivity = (change: ActivityChange) =>
  apiClient.patch<StudentActivities>('/me/activities', change);
