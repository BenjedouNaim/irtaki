import { useAuthStore } from '@/shared/auth';
import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  TopBar,
  Banner,
  Button,
  EmptyState,
  Icon,
  SkeletonLoader,
} from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { ARABIC_WEEKDAYS } from '@/shared/utils/arabicDate';
import { useTeacherGroup } from './monitoringQueries';
import { ActivityWeekArrow } from '@/features/studentActivities/activity-week-picker';
import {
  activityKinds,
  activityLabels,
  weekday,
  weekTitle,
} from '@/features/studentActivities/activity-history-copy';
export function TeacherGroupScreen({ id }: { id: string }) {
  const readOnly = useAuthStore((s) => s.role === 'Supervisor');
  const [offset, setOffset] = useState(0);
  const { width } = useWindowDimensions();
  const query = useTeacherGroup(id, offset),
    router = useRouter(),
    data = query.data;
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar title={data?.group.name ?? 'الحلقة'} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: 24,
          gap: 14,
        }}
      >
        {query.isPending ? (
          <SkeletonLoader variant="row" count={5} />
        ) : query.isError || !data ? (
          <Banner
            tone="error"
            message="تعذر تحميل بيانات الحلقة"
            onRetry={() => void query.refetch()}
          />
        ) : (
          <>
            <View className="gap-1 rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark p-3">
              <View className={`${rowStart} items-start gap-2`}>
                <View className={`${rowStart} flex-1 items-center gap-1`}>
                  {width >= 375 && (
                    <View className="w-9 h-9 shrink-0 rounded-full bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center">
                      <Icon name="calendar" tone="brand" />
                    </View>
                  )}
                  <View className="flex-1 items-center">
                    <Text
                      className={`${typography.headingMd} text-center text-brand dark:text-brand-dark`}
                    >
                      {offset === 0 ? 'الأسبوع الحالي' : 'أسبوع سابق'}
                    </Text>
                    <View
                      className={`${rowStart} items-center justify-center w-full`}
                    >
                      <ActivityWeekArrow
                        compact
                        direction="previous"
                        disabled={!data.has_previous}
                        onPress={() => setOffset(offset + 1)}
                      />
                      <Text
                        className={`${typography.bodySm} shrink text-center text-fg-secondary dark:text-fg-secondary-dark`}
                      >
                        {weekTitle(data.week_start, data.week_end)}
                      </Text>
                      <ActivityWeekArrow
                        compact
                        direction="next"
                        disabled={offset === 0}
                        onPress={() => setOffset(offset - 1)}
                      />
                    </View>
                  </View>
                </View>
                <Button
                  label={readOnly ? 'عرض الحضور' : 'تسجيل الحضور'}
                  variant="outline"
                  size="small"
                  className="px-2.5"
                  onPress={() =>
                    router.push({
                      pathname: '/(app)/teacher/groups/[id]/attendance',
                      params: { id, offset: String(offset) },
                    })
                  }
                />
              </View>
              <View
                className={`${rowStart} items-center justify-between gap-2`}
              >
                <Text
                  className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                  style={arabicText}
                >
                  يوم التسميع: {ARABIC_WEEKDAYS[data.group.recitation_day]}
                </Text>
                {offset === 0 && (
                  <Text
                    className={`${typography.bodySm} border-s border-line dark:border-line-dark ps-3 text-fg-secondary dark:text-fg-secondary-dark`}
                    style={arabicText}
                  >
                    اليوم: {weekday(data.today)}
                  </Text>
                )}
              </View>
            </View>
            {data.students.length === 0 ? (
              <EmptyState icon="user" message="لا يوجد طلاب في الحلقة بعد" />
            ) : (
              <View
                className="rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark overflow-hidden"
                testID="teacher-roster"
              >
                <View
                  className={`${rowStart} bg-primary-subtle dark:bg-primary-subtle-dark items-center px-2 py-2 gap-1`}
                >
                  <Text
                    className={`${typography.labelMd} flex-[1.6] text-fg dark:text-fg-dark`}
                    style={arabicText}
                  >
                    الطالب
                  </Text>
                  {activityKinds.map((k) => (
                    <Text
                      key={k}
                      className={`${typography.labelSm} flex-1 text-center text-fg dark:text-fg-dark`}
                    >
                      {activityLabels[k].replace('مراجعة ', 'مراجعة\n')}
                    </Text>
                  ))}
                  <View className="w-5" />
                </View>
                {data.students.map((s) => (
                  <Pressable
                    key={s.membership_id}
                    testID={`teacher-student-${s.membership_id}`}
                    onPress={() =>
                      router.push({
                        pathname: '/(app)/teacher/memberships/[id]/performance',
                        params: offset
                          ? { id: s.membership_id, offset: String(offset) }
                          : { id: s.membership_id },
                      })
                    }
                    accessibilityRole="button"
                    className={`${rowStart} items-center px-2 py-3 min-h-14 gap-1 border-t border-line dark:border-line-dark`}
                  >
                    <Text
                      className={`${typography.bodyMdMedium} flex-[1.6] text-fg dark:text-fg-dark`}
                      style={arabicText}
                    >
                      {s.full_name}
                    </Text>
                    {activityKinds.map((k) => {
                      const c = s.counts[k];
                      return (
                        <Text
                          key={k}
                          className={`${typography.labelMd} flex-1 text-center ${c.expected > 0 && c.completed === c.expected ? 'text-brand dark:text-brand-dark' : 'text-fg-secondary dark:text-fg-secondary-dark'}`}
                          style={{ writingDirection: 'ltr' }}
                        >
                          {c.expected
                            ? `\u2066${c.completed}/${c.expected}\u2069`
                            : '—'}
                        </Text>
                      );
                    })}
                    <Icon name="chevron-left" tone="brand" size={18} />
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
