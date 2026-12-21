import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { ActivityWeek } from '@/shared/api/activities.client';
import { TopBar, Banner, SkeletonLoader } from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { arabicText } from '@/shared/theme/arabicText';
import { listSurahs } from '@/shared/api/quran.client';
import { rangeText, surahName } from './ActivitySheets';
import { ACTIVITY_CARD, TaskTitle } from './StudentActivitiesHome';
import { dayTitle } from './activity-history-copy';
import { ActivityTaskTiming } from './activity-task-timing';
export function ActivityDayView({
  date,
  query,
  studentName,
}: {
  date: string;
  query: UseQueryResult<ActivityWeek>;
  studentName?: string;
}) {
  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    staleTime: Infinity,
  });
  const a = query.data?.days.find((d) => d.date === date)?.activity,
    names = surahs.data ?? [];
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar title={dayTitle(date)} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: 24,
          gap: 14,
        }}
      >
        {studentName && (
          <Text
            className={`${typography.bodyMd} text-center text-fg-secondary dark:text-fg-secondary-dark`}
          >
            {studentName}
          </Text>
        )}
        {query.isPending || surahs.isPending ? (
          <SkeletonLoader variant="card" />
        ) : query.isError || surahs.isError || !a ? (
          <Banner
            tone="error"
            message="تعذر تحميل نشاط هذا اليوم"
            onRetry={() => {
              void query.refetch();
              void surahs.refetch();
            }}
          />
        ) : (
          <>
            {a.memorization && (
              <View className={ACTIVITY_CARD}>
                <Text
                  className={`${typography.headingLg} text-brand dark:text-brand-dark`}
                  style={arabicText}
                >
                  سورة {surahName(names, a.memorization.from.surah)}
                </Text>
                <Text
                  className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
                  style={arabicText}
                >
                  من الآية {a.memorization.from.ayah} إلى الآية{' '}
                  {a.memorization.to.ayah}
                </Text>
                <View className="h-px bg-line dark:bg-line-dark" />
                <ActivityTaskTiming
                  title="الحفظ"
                  icon="book"
                  task={
                    a.memorization.hifdh ?? {
                      completed: a.memorization.completed,
                      timing: null,
                    }
                  }
                  completeLabel="تمّ الحفظ"
                  timezone={query.data?.timezone ?? 'Africa/Tunis'}
                />
                <View className="h-px bg-line dark:bg-line-dark" />
                <ActivityTaskTiming
                  title="التكرار"
                  icon="repeat"
                  task={a.memorization.repetition ?? null}
                  completeLabel="تمّ التكرار"
                  timezone={query.data?.timezone ?? 'Africa/Tunis'}
                />
                {a.memorization.tafsir && (
                  <>
                    <View className="h-px bg-line dark:bg-line-dark" />
                    <TaskTitle
                      title="التفسير"
                      detail="اختياري"
                      icon="file-text"
                      done={a.memorization.tafsir.completed}
                      completion="تمّت قراءة التفسير"
                    />
                  </>
                )}
              </View>
            )}
            {(['recent', 'rotating'] as const).map((kind) => (
              <View key={kind} className={ACTIVITY_CARD}>
                <TaskTitle
                  title={
                    kind === 'recent'
                      ? 'مراجعة المحفوظ الجديد'
                      : 'مراجعة بقية المحفوظ'
                  }
                  icon="layers"
                  done={a[kind].completed}
                  completion="تمّت المراجعة"
                />
                <View className="h-px bg-line dark:bg-line-dark" />
                {a[kind].ranges.length ? (
                  a[kind].ranges.map((r, i) => (
                    <Text
                      key={i}
                      className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark ${i ? 'border-t border-line dark:border-line-dark pt-2' : ''}`}
                      style={arabicText}
                    >
                      {rangeText(r, names)}
                    </Text>
                  ))
                ) : (
                  <Text
                    className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                    style={arabicText}
                  >
                    لا يوجد ورد مراجعة اليوم
                  </Text>
                )}
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}
