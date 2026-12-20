import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '@/shared/components/Icon';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import type { SessionTimeFieldProps } from './session-time-field';

export function SessionTimeField({
  label,
  value,
  onChange,
  testID,
}: SessionTimeFieldProps) {
  function chooseTime() {
    const [hours, minutes] = value.split(':').map(Number);
    const selected = new Date();
    selected.setHours(hours, minutes, 0, 0);
    DateTimePickerAndroid.open({
      mode: 'time',
      value: selected,
      is24Hour: true,
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return;
        onChange(
          [date.getHours(), date.getMinutes()]
            .map((item) => String(item).padStart(2, '0'))
            .join(':'),
        );
      },
    });
  }
  return (
    <Pressable
      onPress={chooseTime}
      accessibilityRole="button"
      accessibilityLabel={`${label}، ${value}`}
      testID={testID}
      className={`${rowStart} items-center justify-between rounded-md border border-line dark:border-line-dark px-4 min-h-12`}
    >
      <Text className={`${typography.bodyMd} text-fg dark:text-fg-dark`}>
        {label}
      </Text>
      <View className={`${rowStart} items-center gap-2`}>
        <Text
          className={`${typography.bodyLg} text-fg dark:text-fg-dark`}
          style={{ writingDirection: 'ltr', fontVariant: ['tabular-nums'] }}
        >
          {value}
        </Text>
        <Icon name="clock" tone="brand" size={20} />
      </View>
    </Pressable>
  );
}
