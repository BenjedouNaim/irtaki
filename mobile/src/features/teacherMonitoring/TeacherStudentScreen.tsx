import React, { useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  TopBar,
  Button,
  Banner,
  SkeletonLoader,
  SegmentedControl,
} from '@/shared/components';
import { useAuthStore } from '@/shared/auth';
import { preferredDay } from '@/features/studentActivities/activity-deadline';
import { listSurahs } from '@/shared/api/quran.client';
import { ActivityWeekView } from '@/features/studentActivities/activity-week-view';
import { MemorizationProgressGrid } from '@/features/studentActivities/StudentProgress';
import { useTeacherStudent } from './monitoringQueries';

export function TeacherStudentScreen({
  id,
  initialOffset = 0,
}: {
  id: string;
  initialOffset?: number;
}) {
  const router = useRouter();
  const supervisor = useAuthStore((s) => s.role === 'Supervisor');
  const [tab, setTab] = useState<'activity' | 'progress'>('activity'),
    [offset, setOffset] = useState(initialOffset);
  const query = useTeacherStudent(id, offset),
    data = query.data;
  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    staleTime: Infinity,
  });
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar
        title={
          data?.archived_on
            ? data.full_name + ' · مؤرشف'
            : (data?.full_name ?? 'الطالب')
        }
      />
      <View className="px-4 pb-3">
        <SegmentedControl
          options={[
            { label: 'النشاط', value: 'activity' },
            { label: 'التقدّم', value: 'progress' },
          ]}
          value={tab}
          onChange={setTab}
          testID="teacher-student-tabs"
        />
      </View>
      {query.isPending || surahs.isPending ? (
        <SkeletonLoader variant="card" />
      ) : query.isError || surahs.isError || !data ? (
        <Banner
          tone="error"
          message="تعذر تحميل نشاط الطالب"
          onRetry={() => {
            void query.refetch();
            void surahs.refetch();
          }}
        />
      ) : tab === 'progress' ? (
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        >
          {supervisor && !data.archived_on && (
            <View className="mb-3">
              <Button
                label="تعديل المحفوظ"
                variant="outline"
                onPress={() =>
                  router.push({
                    pathname: '/(app)/admin/edit-coverage',
                    params: {
                      id: data.membership_id,
                      date: preferredDay(Date.now(), data.timezone, null, null),
                    },
                  })
                }
              />
            </View>
          )}
          <MemorizationProgressGrid progress={data.progress} />
        </ScrollView>
      ) : (
        <ActivityWeekView
          data={data}
          names={surahs.data ?? []}
          onWeekChange={setOffset}
          testIDPrefix="teacher-day"
          onDay={(date) =>
            router.push({
              pathname: '/(app)/teacher/memberships/[id]/activity-day',
              params: { id, date, offset: String(offset) },
            })
          }
        />
      )}
    </View>
  );
}
