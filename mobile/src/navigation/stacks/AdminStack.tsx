import { SCOPE_LABELS, useAuthStore } from '@/shared/auth';
import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import {
  TopBar,
  Banner,
  TabBar,
  Icon,
  SkeletonLoader,
} from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { PaymentComingSoonScreen } from '@/features/payments/screens/PaymentComingSoonScreen';
import { GroupsListScreen } from '@/features/groups/screens/GroupsListScreen';
import { StaffUsersListScreen } from '@/features/admin/screens/StaffUsersListScreen';
import type { AdminDashboardDto } from '@/shared/api/dashboard.client';
import { useDashboard } from '@/features/dashboard/hooks/useDashboard';
import { describeDashboardError } from '@/features/dashboard/utils/dashboardCopy';
import { AdminSummaryTiles } from '@/features/admin/components/AdminSummaryTiles';

/** Figma 39:35 — the role line under the frame's centre-name headline. */
const ROLE_LINE = 'مشرف';

/** The existing menu stays available when dashboard counts fail to load. */
export function AdminStack() {
  const scope = useAuthStore((s) => s.supervisorScope);
  const router = useRouter();
  const [tab, setTab] = useState('groups');
  const { data, isLoading, isError, error, refetch } =
    useDashboard<AdminDashboardDto>();

  const openUsers = () => setTab('users');
  const summary = (
    <>
      <Text
        className={`w-full ${typography.bodySm} text-right text-fg-secondary dark:text-fg-secondary-dark`}
        testID="admin-role-line"
      >
        {scope ? `مشرف · ${SCOPE_LABELS[scope]}` : ROLE_LINE}
      </Text>

      {isLoading && !data ? (
        <View className="w-full" testID="admin-summary-loading">
          <SkeletonLoader variant="dashboard" />
        </View>
      ) : (
        <>
          {isError ? (
            <Banner
              tone="error"
              message={describeDashboardError(error)}
              onRetry={() => void refetch()}
              testID="admin-summary-error"
            />
          ) : null}
          <AdminSummaryTiles
            groupCount={data?.group_count ?? null}
            staffCount={data?.staff_count ?? null}
            studentCount={data?.student_count ?? null}

            onStaffPress={openUsers}
          />
        </>
      )}
    </>
  );
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark" testID="admin-stack">
      {tab === 'groups' && (
        <TopBar
          title="الحلقات"
          back={false}
          testID="admin-top-bar"
          trailing={
            <Pressable
              testID="profile-button"
              onPress={() => router.push('/(app)/profile')}
              accessibilityRole="button"
              accessibilityLabel="الملف الشخصي"
              hitSlop={4}
              className="w-10 h-10 rounded-full items-center justify-center active:opacity-80"
            >
              <Icon name="user" size={22} tone="primary" />
            </Pressable>
          }
        />
      )}
      {tab === 'groups' ? (
        <GroupsListScreen header={summary} />
      ) : tab === 'payment' ? (
        <PaymentComingSoonScreen />
      ) : (
        <StaffUsersListScreen
          key={tab}
          requests={tab === 'requests'}
          embedded
        />
      )}
      <TabBar
        activeKey={tab}
        onSelect={setTab}
        bottomInset={0}
        testID="supervisor-tabs"
        items={[
          { key: 'groups', label: 'الحلقات', icon: 'book' },
          { key: 'requests', label: 'الطلبات', icon: 'inbox' },
          { key: 'users', label: 'المستخدمون', icon: 'users' },
          { key: 'payment', label: 'الدفع', icon: 'wallet' },
        ]}
      />
    </View>
  );
}
