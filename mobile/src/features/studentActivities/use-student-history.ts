import { useQuery } from '@tanstack/react-query';
import { getStudentActivityWeek } from '@/shared/api/activities.client';
import { useAuthStore } from '@/shared/auth';

export const studentHistoryKey = (userId: string | null) => [
  'student-activity-history',
  userId,
];

export function useStudentHistory(offset: number) {
  const user = useAuthStore((state) => state.userId);
  return useQuery({
    queryKey: [...studentHistoryKey(user), offset],
    queryFn: () => getStudentActivityWeek(offset),
    enabled: !!user,
  });
}
