import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

function RegistrationRecorded() {
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();
  return (
    <View
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      style={{ paddingBottom: Math.max(insets.bottom + 20, 32) }}
      testID="registration-recorded"
    >
      <OnboardingHeader />
      <View className="flex-1 items-center justify-center px-5 gap-5">
        <View className="w-28 h-28 bg-primary-subtle dark:bg-primary-subtle-dark rounded-full items-center justify-center">
          <Icon name="circle-check" size={64} tone="brand" />
        </View>
        <Text
          accessibilityRole="header"
          className={`${typography.headingXl} text-center text-brand dark:text-brand-dark`}
          style={{ lineHeight: 44 }}
        >
          تم تسجيل طلبك بنجاح
        </Text>
        <Text
          className={`${typography.bodyLg} text-center text-fg-secondary dark:text-fg-secondary-dark`}
        >
          سيتواصل معك فريق الإدارة عند توفر مستجدات بشأن تسجيلك.
        </Text>
      </View>
      <AccountPrivacyLinks />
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
    <RegistrationRecorded />
  ) : (
    <OnboardingScreen
      key={userId}
      onRecorded={() => queryClient.setQueryData(queryKey, { completed: true })}
    />
  );
}
