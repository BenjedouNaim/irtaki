import { arabicText } from '@/shared/theme/arabicText';
import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { SheetHandle } from './SheetHandle';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import type { ModalSheetProps } from './nativeSheetState';
import { NativeModalSheet } from './NativeModalSheet';

/** Shared content-sized modal sheet; callers manage their internal navigation. */
function FallbackModalSheet({
  visible,
  title,
  onClose,
  onDismiss,
  children,
  tall = false,
  testID,
}: ModalSheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDismiss ?? onClose}
      statusBarTranslucent
      testID={testID}
    >
      <KeyboardAvoidingView
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end"
        style={{ backgroundColor: 'rgba(0,0,0,0.35)' }}
      >
        <Pressable
          className="flex-1"
          accessible={false}
          onPress={onDismiss ?? onClose}
        />
        <View
          accessibilityViewIsModal
          className="bg-surface dark:bg-surface-dark rounded-t-3xl px-5"
          style={{
            maxHeight: '90%',
            ...(tall ? { height: '82%' } : {}),
            paddingBottom: Math.max(insets.bottom, 20),
          }}
        >
          <SheetHandle />
          <View
            className={`${rowStart} items-center justify-between gap-3 pb-4`}
          >
            <Text
              accessibilityRole="header"
              className={`${typography.headingLg} flex-1 text-right text-brand dark:text-brand-dark`}
              style={arabicText}
            >
              {title}
            </Text>
            <Pressable
              className="w-12 h-12 items-center justify-center"
              accessibilityRole="button"
              accessibilityLabel="إغلاق"
              onPress={onClose}
              testID={testID ? `${testID}-close` : undefined}
            >
              <Icon name="x" tone="secondary" />
            </Pressable>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ModalSheet(props: ModalSheetProps) {
  return Platform.OS === 'android' ? (
    <NativeModalSheet {...props} />
  ) : (
    <FallbackModalSheet {...props} />
  );
}
