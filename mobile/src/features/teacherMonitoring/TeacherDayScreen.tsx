import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { TopBar, Banner, SkeletonLoader } from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { arabicText } from '@/shared/theme/arabicText';
import { listSurahs } from '@/shared/api/quran.client';
import {
  rangeText,
  surahName,
} from '@/features/studentActivities/ActivitySheets';
import {
  ACTIVITY_CARD,
  TaskTitle,
} from '@/features/studentActivities/StudentActivitiesHome';
import { useTeacherStudent } from './monitoringQueries';
import { dayTitle } from './monitoringCopy';
export function TeacherDayScreen({
  id,
  date,
  offset,
}: {
  id: string;
  date: string;
  offset: number;
}) {
  const query = useTeacherStudent(id, offset),
    surahs = useQuery({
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
        {query.data && (
          <Text
            className={`${typography.bodyMd} text-center text-fg-secondary dark:text-fg-secondary-dark`}
          >
            {query.data.full_name}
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
                <TaskTitle
                  title="الحفظ"
                  icon="book"
                  done={a.memorization.completed}
                  completion="تمّ الحفظ"
                />
                <View className="h-px bg-line dark:bg-line-dark" />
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
              </View>
            )}
            {(['recent', 'rotating'] as const).map((kind) => (
              <View key={kind} className={ACTIVITY_CARD}>
                <TaskTitle
                  title={
                    kind === 'recent'
                      ? 'مراجعة المحفوظ الحديث'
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
