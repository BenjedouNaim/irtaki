import React, { useState } from 'react';
import { I18nManager, View, Text, ScrollView } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoogleSignInButton } from '@/features/auth/components/GoogleSignInButton';
import { AccountPrivacyLinks } from '@/shared/components/AccountPrivacyLinks';
import { Banner } from '@/shared/components/Banner';
import { typography } from '@/shared/theme/typography';
import { authenticateWithGoogle } from '@/shared/api/auth.client';
import { useAuthStore } from '@/shared/auth/authStore';
import {
  signInWithGoogle,
  signOutFirebase,
} from '@/shared/auth/firebase-session';
import { ApiError } from '@/shared/api/types';

export interface LoginScreenProps {
  onLoginSuccess?: (role: string) => void;
}

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const insets = useSafeAreaInsets();
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSignIn = async () => {
    if (isSubmitting) return;
    setGeneralError(null);
    setIsSubmitting(true);
    try {
      const token = await signInWithGoogle();
      if (!token) return; // The account picker was cancelled.
      const me = await authenticateWithGoogle(token);
      useAuthStore.getState().setSession(token, me.role, me.id);
      onLoginSuccess?.(me.role);
    } catch (error) {
      await signOutFirebase().catch(() => {});
      setGeneralError(
        error instanceof ApiError
          ? error.message
          : 'تعذر تسجيل الدخول. يرجى المحاولة مرة أخرى.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      contentContainerStyle={{
        flexGrow: 1,
        paddingBottom: Math.max(insets.bottom + 24, 32),
      }}
      showsVerticalScrollIndicator={false}
      testID="login-screen"
    >
      <StatusBar style="light" />
      <View
        className="w-full"
        style={{
          aspectRatio: 1154 / 1363,
          maxWidth: 520,
          alignSelf: 'center',
          direction: 'ltr',
        }}
      >
        <Image
          source={require('../../../../assets/images/login-hero.svg')}
          style={{ width: '100%', height: '100%' }}
          contentFit="contain"
          accessibilityIgnoresInvertColors
          accessible={false}
        />
        <Text
          className={`${typography.displayLg} text-white`}
          accessibilityRole="header"
          style={{
            position: 'absolute',
            start: 36,
            top: insets.top + 28,
            // Leave room for the Arabic descender and kasra below the wordmark.
            lineHeight: 72,
            writingDirection: 'rtl',
          }}
        >
          ارتقِ
        </Text>
      </View>

      <View
        className="w-full px-5"
        style={{ maxWidth: 520, alignSelf: 'center', gap: 36, paddingTop: 4 }}
      >
        <View className="gap-3">
          <Text
            accessibilityRole="header"
            className={`${typography.headingXl} text-brand dark:text-brand-dark`}
            style={{
              writingDirection: 'rtl',
              textAlign: I18nManager.isRTL ? 'left' : 'right',
              fontSize: 34,
              lineHeight: 56,
            }}
          >
            أهلاً بك في ارتقِ
          </Text>
          <Text
            className={`${typography.bodyLg} text-fg dark:text-fg-dark`}
            style={{
              writingDirection: 'rtl',
              textAlign: I18nManager.isRTL ? 'left' : 'right',
            }}
          >
            تابع الحفظ والمراجعة وتقدّمك في حلقتك.
          </Text>
        </View>

        {generalError ? (
          <Banner
            message={generalError}
            tone="error"
            icon="circle-x"
            testID="login-general-error"
          />
        ) : null}

        <View className="gap-4">
          <GoogleSignInButton onPress={handleSignIn} loading={isSubmitting} />
          <Text
            className={`${typography.bodySm} text-center text-fg-secondary dark:text-fg-secondary-dark`}
          >
            يُنشأ حسابك تلقائياً عند تسجيل الدخول لأول مرة.
          </Text>
        </View>
        <AccountPrivacyLinks showDeletion={false} />
      </View>
    </ScrollView>
  );
}
