import { arabicText } from '@/shared/theme/arabicText';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import React from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Icon, IconName } from '@/shared/components/Icon';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';

export function OnboardingHeader({
  progress,
  onBack,
}: {
  progress?: number;
  onBack?: () => void;
}) {
  const scheme = useColorScheme();
  return (
    <View className="gap-4 px-5 pt-3 pb-5">
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View
        className={`${rowStart} items-center min-h-12 ${onBack ? 'justify-between' : 'justify-end'}`}
      >
        {onBack && (
          <Pressable
            testID="onboarding-back"
            accessibilityRole="button"
            accessibilityLabel="رجوع"
            onPress={onBack}
            className="w-12 h-12 items-center justify-center"
          >
            <Icon name="chevron-right" size={26} tone="brand" />
          </Pressable>
        )}
        <Text
          className={`${typography.headingXl} text-identity dark:text-identity-dark`}
          style={{ lineHeight: 46 }}
        >
          ارتقِ
        </Text>
      </View>
      {progress !== undefined && (
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round(progress * 100),
          }}
          className="h-[6px] bg-muted dark:bg-muted-dark rounded-full overflow-hidden"
          style={{ direction: 'rtl' }}
        >
          <View
            className="h-full bg-identity dark:bg-identity-dark rounded-full"
            style={{ width: `${progress * 100}%`, alignSelf: 'flex-start' }}
          />
        </View>
      )}
    </View>
  );
}

export function OnboardingLayout({
  progress,
  onBack,
  children,
  scrollable = true,
}: {
  progress: number;
  onBack?: () => void;
  children: React.ReactNode;
  scrollable?: boolean;
}) {
  return (
    <KeyboardAvoidingView
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}
    >
      <OnboardingHeader progress={progress} onBack={onBack} />
      {scrollable ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: 20,
            gap: 20,
          }}
        >
          {children}
        </ScrollView>
      ) : (
        <View className="flex-1 px-5">{children}</View>
      )}
    </KeyboardAvoidingView>
  );
}

export function StepTitle({
  title,
  icon,
  subtitle,
  onHelp,
}: {
  title: string;
  icon?: IconName;
  subtitle?: string;
  onHelp?: () => void;
}) {
  return (
    <View className="gap-2">
      <View className={`${rowStart} items-center gap-3`}>
        {icon && (
          <View className="w-11 h-11 rounded-full bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center">
            <Icon name={icon} tone="brand" size={26} />
          </View>
        )}
        <Text
          accessibilityRole="header"
          className={`${typography.headingLg} flex-1 text-identity dark:text-identity-dark text-right`}
          style={{ ...arabicText, lineHeight: 38 }}
        >
          {title}
        </Text>
        {onHelp && (
          <Pressable
            className="w-10 min-h-12 items-center justify-center"
            onPress={onHelp}
            accessibilityRole="button"
            accessibilityLabel="كيف تحدّد محفوظك؟"
            testID="memorization-help"
          >
            <Icon name="circle-help" tone="brand" size={22} />
          </Pressable>
        )}
      </View>
      {subtitle && (
        <Text
          className={`${typography.bodyMd} text-right text-fg-secondary dark:text-fg-secondary-dark`}
          style={arabicText}
        >
          {subtitle}
        </Text>
      )}
    </View>
  );
}
