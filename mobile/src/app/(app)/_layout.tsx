import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeColors } from '@/shared/theme/colors';
import { useAuthStore } from '@/shared/auth';

export default function AppLayout() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  // Headers are hidden (UF §31 screens draw their own back control), so the
  // native stack applies no top inset itself. Pad every authenticated screen's
  // content below the status bar / notch on both platforms; scroll views that
  // use contentInsetAdjustmentBehavior="automatic" see no overlap afterwards
  // and therefore add nothing on top of this.
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { paddingTop: insets.top },
      }}
    >
      <Stack.Screen
        name="user"
        options={{
          contentStyle: {
            paddingTop: insets.top,
            backgroundColor: colors.bgCanvas,
          },
        }}
      />
      <Stack.Screen
        name="native-sheet"
        options={{
          presentation: 'formSheet',
          sheetAllowedDetents: 'fitToContents',
          sheetCornerRadius: 28,
          contentStyle: { backgroundColor: colors.bgSurface },
        }}
      />
      <Stack.Screen
        name="native-sheet-tall"
        options={{
          presentation: 'formSheet',
          sheetAllowedDetents: [0.82],
          sheetCornerRadius: 28,
          contentStyle: { backgroundColor: colors.bgSurface },
        }}
      />
    </Stack>
  );
}
