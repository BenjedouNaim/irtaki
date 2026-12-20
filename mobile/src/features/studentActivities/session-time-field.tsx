import { Text, TextInput, View } from 'react-native';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';

export interface SessionTimeFieldProps {
  label: string;
  value: string;
  onChange: (time: string) => void;
  testID: string;
}

export function SessionTimeField({
  label,
  value,
  onChange,
  testID,
}: SessionTimeFieldProps) {
  return (
    <View
      className={`${rowStart} items-center justify-between rounded-md border border-line dark:border-line-dark px-4 min-h-12`}
    >
      <Text className={`${typography.bodyMd} text-fg dark:text-fg-dark`}>
        {label}
      </Text>
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        maxLength={5}
        placeholder="HH:mm"
        className={`${typography.bodyMd} text-left text-fg dark:text-fg-dark min-w-[78px] min-h-12`}
        style={{ writingDirection: 'ltr', fontVariant: ['tabular-nums'] }}
      />
    </View>
  );
}
