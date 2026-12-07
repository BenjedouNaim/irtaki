import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/auth';
import {
  getTeacherGroupActivity,
  getTeacherStudentActivity,
} from '@/shared/api/teacher-monitoring.client';
export function useTeacherGroup(id: string) {
  const user = useAuthStore((s) => s.userId);
  return useQuery({
    queryKey: ['teacher-group-activity', user, id],
    queryFn: () => getTeacherGroupActivity(id),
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
