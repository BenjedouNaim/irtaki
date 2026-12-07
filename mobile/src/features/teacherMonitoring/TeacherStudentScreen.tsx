import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  TopBar,
  Banner,
  Icon,
  SkeletonLoader,
  SegmentedControl,
} from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import { arabicText } from '@/shared/theme/arabicText';
import { listSurahs } from '@/shared/api/quran.client';
import {
  segmentLabel,
  surahName,
} from '@/features/studentActivities/ActivitySheets';
import { MemorizationProgressGrid } from '@/features/studentActivities/StudentProgress';
import { useTeacherStudent } from './monitoringQueries';
import {
  activityKinds,
  activityLabels,
  dayTitle,
  weekTitle,
} from './monitoringCopy';
export function TeacherStudentScreen({ id }: { id: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<'activity' | 'progress'>('activity'),
    [offset, setOffset] = useState(0);
  const query = useTeacherStudent(id, offset),
    data = query.data;
  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    staleTime: Infinity,
  });
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar title={data?.full_name ?? 'الطالب'} />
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
      ) : (
        <>
          {tab === 'activity' && (
            <View
              className={`${rowStart} mx-4 mb-3 items-center rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark p-2`}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="الأسبوع السابق"
                disabled={!data.has_previous}
                onPress={() => setOffset((o) => o + 1)}
                className={`w-12 h-12 items-center justify-center ${data.has_previous ? '' : 'opacity-40'}`}
              >
                <Icon
                  name="chevron-right"
                  tone={data.has_previous ? 'brand' : 'disabled'}
                />
              </Pressable>
              <View className="flex-1 items-center">
                <Text
                  className={`${typography.headingSm} text-brand dark:text-brand-dark`}
                >
                  {offset === 0 ? 'الأسبوع الحالي' : 'أسبوع سابق'}
                </Text>
                <Text
                  className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                >
                  {weekTitle(data.week_start, data.week_end)}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="الأسبوع التالي"
                disabled={offset === 0}
                onPress={() => setOffset((o) => o - 1)}
                className={`w-12 h-12 items-center justify-center ${offset === 0 ? 'opacity-40' : ''}`}
              >
                <Icon
                  name="chevron-left"
                  tone={offset === 0 ? 'disabled' : 'brand'}
                />
              </Pressable>
            </View>
          )}
          <ScrollView
            className="flex-1"
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: 24,
              gap: 12,
            }}
          >
            {tab === 'progress' ? (
              <MemorizationProgressGrid progress={data.progress} />
            ) : (
              data.days.map((day) => {
                const a = day.activity;
                const today = day.date === data.today;
                return (
                  <Pressable
                    key={day.date}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !a }}
                    disabled={!a}
                    testID={`teacher-day-${day.date}`}
                    onPress={() =>
                      router.push({
                        pathname:
                          '/(app)/teacher/memberships/[id]/activity-day',
                        params: { id, date: day.date, offset: String(offset) },
                      })
                    }
                    className="rounded-lg overflow-hidden border border-line dark:border-line-dark bg-surface dark:bg-surface-dark"
                  >
                    <View
                      className={`${rowStart} items-center justify-between p-3 ${today ? 'bg-primary-subtle dark:bg-primary-subtle-dark' : 'bg-subtle dark:bg-subtle-dark'}`}
                    >
                      <Text
                        className={`${typography.headingSm} text-fg dark:text-fg-dark`}
                        style={arabicText}
                      >
                        {dayTitle(day.date)}
                        {today ? ' · اليوم' : ''}
                      </Text>
                      {a && <Icon name="chevron-left" tone="brand" size={20} />}
                    </View>
                    {!a ? (
                      <Text
                        className={`${typography.bodySm} p-3 text-fg-secondary dark:text-fg-secondary-dark`}
                        style={arabicText}
                      >
                        —
                      </Text>
                    ) : (
                      activityKinds.map((kind) => {
                        const part = a[kind];
                        const ranges =
                          kind === 'memorization'
                            ? a.memorization
                              ? [a.memorization]
                              : []
                            : a[kind].ranges;
                        const r = ranges[0];
                        const names = surahs.data ?? [];
                        const details = !r
                          ? '—'
                          : r.from.surah === r.to.surah
                            ? `${surahName(names, r.from.surah)}، ${r.from.ayah} إلى ${r.to.ayah}`
                            : `من ${surahName(names, r.from.surah)} ${r.from.ayah} إلى ${surahName(names, r.to.surah)} ${r.to.ayah}`;
                        return (
                          <View
                            key={kind}
                            className={`${rowStart} items-center gap-2 p-3 border-t border-line dark:border-line-dark`}
                          >
                            <Text
                              className={`${typography.bodySm} w-20 text-fg-secondary dark:text-fg-secondary-dark`}
                              style={arabicText}
                            >
                              {activityLabels[kind]}
                            </Text>
                            <View className="flex-1">
                              <Text
                                className={`${typography.bodyMdMedium} text-fg dark:text-fg-dark`}
                                style={arabicText}
                              >
                                {details}
                              </Text>
                              {ranges.length > 1 && (
                                <Text
                                  className={`${typography.labelSm} text-fg-secondary dark:text-fg-secondary-dark`}
                                  style={arabicText}
                                >
                                  {segmentLabel(ranges.length)}
                                </Text>
                              )}
                            </View>
                            <View className="w-6 h-6 items-center justify-center">
                              {ranges.length > 0 && (
                                <View
                                  accessible
                                  accessibilityLabel={
                                    part?.completed ? 'مكتمل' : 'غير مكتمل'
                                  }
                                  className={`w-5 h-5 rounded-full items-center justify-center ${part?.completed ? 'bg-primary' : 'border-2 border-line-strong dark:border-line-dark'}`}
                                >
                                  {part?.completed && (
                                    <Icon
                                      name="check"
                                      tone="on-primary"
                                      size={14}
                                    />
                                  )}
                                </View>
                              )}
                            </View>
                          </View>
                        );
                      })
                    )}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </>
      )}
    </View>
  );
}
