import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Banner, EmptyState, Icon, SkeletonLoader } from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import type { TeacherDashboardDto } from '@/shared/api/dashboard.client';
import { useDashboard } from '@/features/dashboard/hooks/useDashboard';
import { describeDashboardError } from '@/features/dashboard/utils/dashboardCopy';
import { TeacherGroupCard } from '@/features/dashboard/components/TeacherGroupCard';
import { HomeHeader } from '@/features/dashboard/components/HomeHeader';
export function TeacherStack() {
  const router = useRouter();
  const { data, isLoading, isError, error, refetch } =
    useDashboard<TeacherDashboardDto>();
  return (
    <View
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      testID="teacher-stack"
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 24,
          gap: 18,
        }}
      >
        <HomeHeader
          showBrand
          showMembership={false}
          onOpenProfile={() => router.push('/(app)/profile')}
        />
        <View className={`${rowStart} items-center gap-3`}>
          <View className="w-11 h-11 rounded-full bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center">
            <Icon name="layers" tone="brand" />
          </View>
          <Text
            className={`${typography.headingLg} text-brand dark:text-brand-dark`}
          >
            حلقاتي
          </Text>
        </View>
        {isLoading && !data ? (
          <SkeletonLoader
            variant="row"
            count={3}
            testID="teacher-groups-skeleton"
          />
        ) : isError || !data ? (
          <Banner
            tone="error"
            message={describeDashboardError(error)}
            onRetry={() => void refetch()}
            testID="teacher-groups-error"
          />
        ) : data.groups.length === 0 ? (
          <EmptyState
            icon="layers"
            message="لم تُسند إليك أي حلقة بعد"
            testID="teacher-groups-empty"
          />
        ) : (
          <View className="gap-2" testID="teacher-groups-list">
            {data.groups.map((group) => (
              <TeacherGroupCard
                key={group.id}
                group={group}
                testID={`teacher-group-row-${group.id}`}
                onPress={() =>
                  router.push({
                    pathname: '/(app)/teacher/groups/[id]/roster',
                    params: { id: group.id },
                  })
                }
              />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
