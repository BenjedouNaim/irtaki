import '@/global.css';
import React, { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from '@react-navigation/native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts,
  NotoSansArabic_400Regular,
  NotoSansArabic_500Medium,
  NotoSansArabic_600SemiBold,
} from '@expo-google-fonts/noto-sans-arabic';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { enforceRTL } from '@/shared/config/rtl';
import { AppViewport } from '@/shared/components/AppViewport';
import { PushNotifications } from '@/features/notifications/components/PushNotifications';

import { restoreFirebaseToken } from '@/shared/auth/firebase-session';
import { request } from '@/shared/api/client';
import type { MeResponse } from '@/shared/api/me.client';
import { useAuthStore } from '@/shared/auth';
import { useRequiredUpdate } from '@/shared/updates/use-required-update';
import { useImmediateOtaUpdate } from '@/shared/updates/use-immediate-ota-update';
import { RequiredUpdateScreen } from '@/shared/updates/required-update-screen';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 1000 * 60 * 5,
    },
  },
});

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const updateStatus = useRequiredUpdate();
  useImmediateOtaUpdate(updateStatus === 'allowed');
  const [authHydrated, setAuthHydrated] = React.useState(false);
  const authRestorationStarted = React.useRef(false);

  // Noto Sans Arabic Regular/Medium/SemiBold — the Figma type scale. If the
  // fonts fail to load the app still renders with the platform fallback.
  const [fontsLoaded, fontError] = useFonts({
    NotoSansArabic_400Regular,
    NotoSansArabic_500Medium,
    NotoSansArabic_600SemiBold,
  });

  useEffect(() => {
    enforceRTL();
  }, []);

  // Never let one Google account inherit a previous account's cached data.
  useEffect(
    () =>
      useAuthStore.subscribe((next, previous) => {
        if (next.userId !== previous.userId) queryClient.clear();
      }),
    [],
  );

  useEffect(() => {
    if (updateStatus !== 'allowed' || authRestorationStarted.current) return;
    authRestorationStarted.current = true;
    async function restoreSession() {
      try {
        const token = await restoreFirebaseToken();
        if (token) {
          const me = await request<MeResponse>('/me', {
            skipAuth: true,
            headers: { Authorization: `Bearer ${token}` },
          });
          useAuthStore.getState().setSession(token, me.role, me.id);
        }
      } catch {
        // Not authenticated
      } finally {
        useAuthStore.getState().setLoading(false);
        setAuthHydrated(true);
      }
    }
    void restoreSession();
  }, [updateStatus]);

  useEffect(() => {
    if (
      (fontsLoaded || fontError) &&
      (updateStatus === 'required' ||
        (updateStatus === 'allowed' && authHydrated))
    ) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError, authHydrated, updateStatus]);

  if ((!fontsLoaded && !fontError) || updateStatus === 'checking') {
    return null;
  }

  if (updateStatus === 'required') {
    return <RequiredUpdateScreen />;
  }

  if (!authHydrated) {
    return null;
  }

  return (
    <AppViewport>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <QueryClientProvider client={queryClient}>
          <PushNotifications />
          <ThemeProvider
            value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}
          >
            <Stack screenOptions={{ headerShown: false }} />
          </ThemeProvider>
        </QueryClientProvider>
      </GestureHandlerRootView>
    </AppViewport>
  );
}
