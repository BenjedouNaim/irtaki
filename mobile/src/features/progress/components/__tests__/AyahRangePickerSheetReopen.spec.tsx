import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AyahRangePickerSheet } from '../AyahRangePickerSheet';

// Record every `tall` value the sheet is rendered with. On Android a change of
// `tall` while visible re-presents the native sheet (router.replace); doing that
// right after the initial presentation crashed expo-router.
const mockTallHistory: boolean[] = [];
jest.mock('@/shared/components/ModalSheet', () => ({
  ModalSheet: ({
    visible,
    tall,
    onDismiss,
    children,
  }: {
    visible: boolean;
    tall?: boolean;
    onDismiss?: () => void;
    children: React.ReactNode;
  }) => {
    if (!visible) return null;
    mockTallHistory.push(Boolean(tall));
    const { Pressable, Text, View } = jest.requireActual('react-native');
    return (
      <View>
        <Pressable testID="native-dismiss" onPress={onDismiss}>
          <Text>dismiss</Text>
        </Pressable>
        {children}
      </View>
    );
  },
}));

const surahs = [
  { number: 1, name_ar: 'الفَاتِحة', ayah_count: 7, ordinal_offset: 0 },
  { number: 2, name_ar: 'البَقَرَة', ayah_count: 286, ordinal_offset: 7 },
];

describe('AyahRangePickerSheet reopened after a native dismissal', () => {
  it.each(['range-from', 'range-to'])(
    'reopens on the compact summary after leaving the %s surah list without confirming',
    (endpoint) => {
      mockTallHistory.length = 0;
      const props = { surahs, onCancel: jest.fn(), onConfirm: jest.fn() };
      const { rerender } = render(<AyahRangePickerSheet visible {...props} />);

      // Open the surah list, then leave it with the system back/swipe gesture,
      // which dismisses the whole native sheet and closes the picker.
      fireEvent.press(screen.getByTestId(endpoint));
      expect(mockTallHistory.at(-1)).toBe(true);
      fireEvent.press(screen.getByTestId('native-dismiss'));
      expect(props.onCancel).toHaveBeenCalledTimes(1);
      rerender(<AyahRangePickerSheet visible={false} {...props} />);

      // Reopen: the sheet must present compact and stay compact.
      mockTallHistory.length = 0;
      rerender(<AyahRangePickerSheet visible {...props} />);
      expect(mockTallHistory.length).toBeGreaterThan(0);
      expect(mockTallHistory.every((tall) => tall === false)).toBe(true);
      expect(screen.getByTestId('range-from')).toBeTruthy();
    },
  );
});
