import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getStudentActivities,
  updateStudentActivity,
} from '@/shared/api/activities.client';
import { useAuthStore } from '@/shared/auth';
import { studentHistoryKey } from './use-student-history';
export function useStudentActivities() {
  const id = useAuthStore((s) => s.userId);
  const key = ['student-activities', id];
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: getStudentActivities,
    enabled: !!id,
    staleTime: 0,
    refetchInterval: 60_000,
  });
  const mutation = useMutation({
    mutationFn: (change: Parameters<typeof updateStudentActivity>[0]) =>
      updateStudentActivity(change),
    onMutate: async () => {
      await client.cancelQueries({ queryKey: key });
    },
    onSuccess: (data) => {
      client.setQueryData(key, data);
      void client.invalidateQueries({ queryKey: studentHistoryKey(id) });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const { refetch } = query;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch();
    });
    return () => sub.remove();
  }, [refetch]);
  return { query, mutation };
}
