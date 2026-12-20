import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/auth';
import {
  getTeacherAttendance,
  getTeacherGroupActivity,
  getTeacherStudentActivity,
} from '@/shared/api/teacher-monitoring.client';
export function useTeacherGroup(id: string, offset = 0) {
  const user = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: ['teacher-group-activity', user, id, offset],
    queryFn: () => getTeacherGroupActivity(id, offset),
    enabled: !!user && !!id,
  });
}
export const teacherAttendanceKey = (
  user: string | null,
  id: string,
  offset: number,
) => ['teacher-attendance', user, id, offset] as const;

export function useTeacherAttendance(id: string, offset: number) {
  const user = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: teacherAttendanceKey(user, id, offset),
    queryFn: () => getTeacherAttendance(id, offset),
    enabled: !!user && !!id,
  });
}
export function useTeacherStudent(id: string, offset: number) {
  const user = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: ['teacher-student-activity', user, id, offset],
    queryFn: () => getTeacherStudentActivity(id, offset),
    enabled: !!user && !!id,
  });
}
