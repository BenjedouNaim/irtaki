import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { SheetHandle } from './SheetHandle';
import { useNativeSheetState } from './nativeSheetState';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import { arabicText } from '@/shared/theme/arabicText';

export function NativeSheetScreen() {
  const sheet = useNativeSheetState((s) => s.sheet);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  useEffect(
    () =>
      navigation.addListener('beforeRemove', (event) => {
        if (event.data.action.type === 'REPLACE') return;
        const state = useNativeSheetState.getState();
        const active = state.sheet;
        if (active) {
          state.setSheet(null);
          (active.onDismiss ?? active.onClose)();
        }
      }),
    [navigation],
  );

  if (!sheet) return null;

  return (
    <View
      accessibilityViewIsModal
      testID={sheet.testID}
      className="bg-surface dark:bg-surface-dark px-5"
      style={{
        ...(sheet.tall ? { flex: 1 } : {}),
        paddingBottom: Math.max(insets.bottom, 20),
      }}
    >
      <SheetHandle />
      <View className={`${rowStart} items-center justify-between gap-3 pb-4`}>
        <Text
          accessibilityRole="header"
          className={`${typography.headingLg} flex-1 text-right text-brand dark:text-brand-dark`}
          style={arabicText}
        >
          {sheet.title}
        </Text>
        <Pressable
          className="w-12 h-12 items-center justify-center"
          accessibilityRole="button"
          accessibilityLabel="إغلاق"
          onPress={sheet.onClose}
          testID={sheet.testID ? `${sheet.testID}-close` : undefined}
        >
          <Icon name="x" tone="secondary" />
        </Pressable>
      </View>
      {sheet.children}
    </View>
  );
}
