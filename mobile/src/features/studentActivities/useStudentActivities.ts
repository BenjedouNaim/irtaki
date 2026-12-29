import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getStudentActivities,
  updateStudentActivity,
} from '@/shared/api/activities.client';
import { useAuthStore } from '@/shared/auth';
import { studentHistoryKey } from './use-student-history';
import { useMe } from '@/features/dashboard/hooks/useMe';
import { useSessionDraft } from './session-draft';
import { preferredDay, deadline } from './activity-deadline';
export function useStudentActivities() {
  const id = useAuthStore((s) => s.userId);
  const me = useMe();
  const zone =
    me.data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const draft = useSessionDraft((s) => s.draft);
  const [now, setNow] = useState(Date.now);
  const date = preferredDay(now, zone, draft, id);
  const key = ['student-activities', id, date];
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: () => getStudentActivities(date),
    enabled: !!id && !me.isPending,
    staleTime: 0,
    refetchInterval: 60_000,
  });
  const mutation = useMutation({
    mutationFn: async (change: Parameters<typeof updateStudentActivity>[0]) => {
      const time = Date.now();
      const active = useSessionDraft.getState().draft;
      if (
        time >= deadline(change.date, zone) &&
        !(
          change.timing &&
          active?.userId === id &&
          active.date === change.date &&
          active.kind === change.activity &&
          active.startedAt < deadline(change.date, zone)
        )
      )
        throw new Error('Activity day ended');
      return updateStudentActivity(change);
    },
    onMutate: async () => {
      await client.cancelQueries({ queryKey: key });
    },
    onSuccess: (data) => {
      client.setQueryData(key, data);
      setNow(Date.now());
      void client.invalidateQueries({ queryKey: studentHistoryKey(id) });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const { refetch } = query;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      timer = setTimeout(tick, 60000 - (time % 60000));
    };
    tick();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNow(Date.now());
        void refetch();
      }
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [refetch]);
  return { query, mutation, now, date, me };
}
