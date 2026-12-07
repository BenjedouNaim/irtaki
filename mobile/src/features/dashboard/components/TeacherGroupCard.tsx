import React from 'react';
import { Pressable, View, Text } from 'react-native';
import { Icon } from '@/shared/components/Icon';
import { typography } from '@/shared/theme/typography';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { ARABIC_WEEKDAYS } from '@/features/dailyReports/utils/arabicDate';
import type { TeacherGroupDto } from '@/shared/api/dashboard.client';
export function TeacherGroupCard({
  group,
  onPress,
  testID = 'teacher-group-card',
}: {
  group: TeacherGroupDto;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      className={`${rowStart} items-center gap-3 p-3 rounded-lg bg-surface dark:bg-surface-dark border border-line dark:border-line-dark`}
    >
      <View className="w-10 h-10 rounded-full bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center">
        <Icon name="book" tone="brand" size={24} />
      </View>
      <View className="flex-1 gap-1">
        <Text
          className={`${typography.headingMd} text-fg dark:text-fg-dark`}
          style={arabicText}
        >
          {group.name}
        </Text>
        <Text
          className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
          style={arabicText}
        >
          يوم التسميع: {ARABIC_WEEKDAYS[group.recitation_day]} ·{' '}
          {group.student_count} طالب
        </Text>
      </View>
      <Icon name="chevron-left" tone="brand" size={22} />
    </Pressable>
  );
}
