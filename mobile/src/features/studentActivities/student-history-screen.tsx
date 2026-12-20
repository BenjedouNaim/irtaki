import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Banner, SkeletonLoader, TopBar } from '@/shared/components';
import { listSurahs } from '@/shared/api/quran.client';
import { arabicText } from '@/shared/theme/arabicText';
import { typography } from '@/shared/theme/typography';
import { ActivityWeekView } from './activity-week-view';
import { useStudentHistory } from './use-student-history';

export function StudentHistoryScreen() {
  const router = useRouter();
  const [offset, setOffset] = useState(0);
  const query = useStudentHistory(offset);
  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    staleTime: Infinity,
  });
  const data = query.data;
  const days = data?.days.filter((day) => day.activity !== null) ?? [];
  return (
    <View className="flex-1" testID="student-history">
      <TopBar title="السجلّ" back={false} />
      {query.isPending || surahs.isPending ? (
        <SkeletonLoader variant="card" />
      ) : query.isError || surahs.isError || !data ? (
        <Banner
          tone="error"
          message="تعذّر تحميل السجلّ"
          onRetry={() => {
            void query.refetch();
            void surahs.refetch();
          }}
        />
      ) : (
        <ActivityWeekView
          data={{ ...data, days }}
          names={surahs.data ?? []}
          testIDPrefix="student-day"
          onWeekChange={setOffset}
          onDay={(date) =>
            router.push({
              pathname: '/(app)/student/activity-day',
              params: { date, offset: String(offset) },
            })
          }
        >
          {days.length === 0 && (
            <Text
              className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
              style={arabicText}
            >
              لا يوجد نشاط لهذا الأسبوع بعد
            </Text>
          )}
        </ActivityWeekView>
      )}
    </View>
  );
}
