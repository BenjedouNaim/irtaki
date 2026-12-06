import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { ModalSheet } from '@/shared/components/ModalSheet';
import { Button } from '@/shared/components/Button';
import { getInputClassName } from '@/shared/components/FormField';
import { validBirthDate } from '../utils/profile';

/** Non-Android fallback for the web preview; Android uses the native picker. */
export function BirthDatePicker({
  value,
  onConfirm,
  onClose,
}: {
  value: string;
  onConfirm: (date: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <ModalSheet
      visible
      title="تاريخ الميلاد"
      onClose={onClose}
      testID="birth-date-picker"
    >
      <View className="gap-4">
        <TextInput
          accessibilityLabel="تاريخ الميلاد"
          placeholder="YYYY-MM-DD"
          value={draft}
          onChangeText={setDraft}
          className={getInputClassName()}
          style={{ textAlign: 'left', writingDirection: 'ltr' }}
        />
        <Button
          label="تأكيد"
          disabled={!validBirthDate(draft)}
          onPress={() => onConfirm(draft)}
        />
      </View>
    </ModalSheet>
  );
}
