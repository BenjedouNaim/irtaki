import React from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import {
  TopBar,
  Banner,
  EmptyState,
  Icon,
  SkeletonLoader,
} from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { ARABIC_WEEKDAYS } from '@/features/dailyReports/utils/arabicDate';
import { useTeacherGroup } from './monitoringQueries';
import {
  activityKinds,
  activityLabels,
  weekday,
  weekTitle,
} from './monitoringCopy';
export function TeacherGroupScreen({ id }: { id: string }) {
  const query = useTeacherGroup(id),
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
            <View
              className={`${rowStart} items-center gap-3 rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark p-3`}
            >
              <View className="w-10 h-10 rounded-full bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center">
                <Icon name="calendar" tone="brand" />
              </View>
              <View className="flex-1 gap-1">
                <Text
                  className={`${typography.headingMd} text-brand dark:text-brand-dark`}
                  style={arabicText}
                >
                  الأسبوع الحالي
                </Text>
                <Text
                  className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                  style={arabicText}
                >
                  {weekTitle(data.week_start, data.week_end)}
                </Text>
                <Text
                  className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                  style={arabicText}
                >
                  يوم التسميع: {ARABIC_WEEKDAYS[data.group.recitation_day]}
                </Text>
              </View>
              <View className="border-s border-line dark:border-line-dark ps-3">
                <Text
                  className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                  style={arabicText}
                >
                  اليوم: {weekday(data.today)}
                </Text>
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
                        params: { id: s.membership_id },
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
