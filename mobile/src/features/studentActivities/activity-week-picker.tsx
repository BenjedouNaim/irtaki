import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '@/shared/components';
import { rowStart } from '@/shared/theme/rtl';
import { typography } from '@/shared/theme/typography';
import type { ActivityWeek } from '@/shared/api/activities.client';
import { weekTitle } from './activity-history-copy';

export function ActivityWeekArrow({
  direction,
  disabled,
  onPress,
  compact = false,
}: {
  direction: 'previous' | 'next';
  disabled: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  const previous = direction === 'previous';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={previous ? 'الأسبوع السابق' : 'الأسبوع التالي'}
      disabled={disabled}
      onPress={onPress}
      hitSlop={compact ? 6 : undefined}
      className={`${compact ? 'w-8 h-8' : 'w-12 h-12'} shrink-0 items-center justify-center ${disabled ? 'opacity-40' : ''}`}
    >
      <Icon
        name={previous ? 'chevron-right' : 'chevron-left'}
        tone={disabled ? 'disabled' : 'brand'}
        size={compact ? 19 : undefined}
      />
    </Pressable>
  );
}

export function ActivityWeekPicker({
  data,
  onWeekChange,
  disabled = false,
}: {
  data: Pick<
    ActivityWeek,
    'archived_on' | 'week_start' | 'week_end' | 'week_offset' | 'has_previous'
  >;
  onWeekChange: (offset: number) => void;
  disabled?: boolean;
}) {
  const offset = data.week_offset;
  return (
    <View
      className={`${rowStart} items-center rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark p-2`}
    >
      <ActivityWeekArrow
        direction="previous"
        disabled={disabled || !data.has_previous}
        onPress={() => onWeekChange(offset + 1)}
      />
      <View className="flex-1 items-center">
        <Text
          className={`${typography.headingSm} text-brand dark:text-brand-dark`}
        >
          {offset === 0
            ? data.archived_on
              ? 'أسبوع الأرشفة'
              : 'الأسبوع الحالي'
            : 'أسبوع سابق'}
        </Text>
        <Text
          className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
        >
          {weekTitle(data.week_start, data.week_end)}
        </Text>
      </View>
      <ActivityWeekArrow
        direction="next"
        disabled={disabled || offset === 0}
        onPress={() => onWeekChange(offset - 1)}
      />
    </View>
  );
}
