import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { homeRouteForRole } from '@/navigation/roleHome';
import { useAuthStore } from '@/shared/auth';
import { useThemeColors } from '@/shared/theme/colors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function AuthLayout() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const role = useAuthStore((state) => state.role);
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  // An authenticated caller has no business on an auth screen: bounce them
  // to their own Home through F-DASH-02's single role→route map, so this
  // layout can never disagree with the entry route about where a role lives.
  if (isAuthenticated && role) {
    return <Redirect href={homeRouteForRole(role)} />;
  }

  // The welcome screen draws its brand artwork under the status bar and
  // positions its content around the safe areas itself.
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: colors.bgCanvas,
          paddingBottom: insets.bottom,
        },
      }}
    />
  );
}
