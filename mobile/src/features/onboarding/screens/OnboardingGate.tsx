import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { getOnboardingStatus } from '@/shared/api/onboarding.client';
import { useAuthStore } from '@/shared/auth';
import { homeRouteForRole } from '@/navigation/roleHome';
import { logoutUser } from '@/shared/api/auth.client';
import { Button } from '@/shared/components/Button';
import { Icon } from '@/shared/components/Icon';
import { AccountPrivacyLinks } from '@/shared/components/AccountPrivacyLinks';
import { Banner } from '@/shared/components/Banner';
import { SkeletonLoader } from '@/shared/components/SkeletonLoader';
import { typography } from '@/shared/theme/typography';
import { OnboardingHeader } from '../components/OnboardingLayout';
import { OnboardingScreen } from './OnboardingScreen';

function RegistrationRecorded({ archived = false }: { archived?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <View
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      style={{ paddingBottom: 20 }}
      testID="registration-recorded"
    >
      <OnboardingHeader />
      <View className="flex-1 items-center justify-center px-5 gap-5">
        <View className="w-28 h-28 bg-primary-subtle dark:bg-primary-subtle-dark rounded-full items-center justify-center">
          <Icon
            name={archived ? 'archive' : 'circle-check'}
            size={64}
            tone="brand"
          />
        </View>
        <Text
          accessibilityRole="header"
          className={`${typography.headingXl} text-center text-brand dark:text-brand-dark`}
          style={{ lineHeight: 44 }}
        >
          {archived ? 'تمت أرشفة عضويتك' : 'تم تسجيل طلبك بنجاح'}
        </Text>
        <Text
          className={`${typography.bodyLg} text-center text-fg-secondary dark:text-fg-secondary-dark`}
        >
          {archived
            ? 'سجلّك وتقدّمك محفوظان. للعودة إلى حلقة، تواصل مع المشرف.'
            : 'سيتواصل معك فريق الإدارة عند توفر مستجدات بشأن تسجيلك.'}
        </Text>
      </View>
      {!archived && <AccountPrivacyLinks />}
      <Button
        label="تسجيل الخروج"
        variant="ghost"
        loading={busy}
        onPress={() => {
          setBusy(true);
          void logoutUser()
            .catch(() => {})
            .finally(() => setBusy(false));
        }}
        testID="registration-logout"
      />
    </View>
  );
}

export function OnboardingGate() {
  const userId = useAuthStore((s) => s.userId);
  const role = useAuthStore((s) => s.role);
  const queryClient = useQueryClient();
  const queryKey = ['onboarding', userId];
  const status = useQuery({
    queryKey,
    queryFn: getOnboardingStatus,
    enabled: Boolean(userId && role === 'User'),
    staleTime: 0,
  });
  if (role !== 'User') return <Redirect href={homeRouteForRole(role)} />;
  if (status.isPending)
    return (
      <View className="flex-1 bg-canvas dark:bg-canvas-dark">
        <OnboardingHeader />
        <View className="p-5">
          <SkeletonLoader variant="card" />
        </View>
      </View>
    );
  if (status.isError && !status.data)
    return (
      <View className="flex-1 bg-canvas dark:bg-canvas-dark">
        <OnboardingHeader />
        <View className="p-5 gap-4">
          <Banner
            message="تعذر تحميل حالة التسجيل. يرجى المحاولة مرة أخرى."
            onRetry={() => void status.refetch()}
          />
          <AccountPrivacyLinks />
          <Button
            label="تسجيل الخروج"
            variant="ghost"
            onPress={() => void logoutUser().catch(() => {})}
          />
        </View>
      </View>
    );
  return status.data?.completed ? (
    <RegistrationRecorded archived={status.data.archived} />
  ) : (
    <OnboardingScreen
      key={userId}
      onRecorded={() => queryClient.setQueryData(queryKey, { completed: true })}
    />
  );
}
