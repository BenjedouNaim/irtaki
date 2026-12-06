import React from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';

export function BirthDatePicker({
  value,
  onConfirm,
  onClose,
}: {
  value: string;
  onConfirm: (date: string) => void;
  onClose: () => void;
}) {
  return (
    <DateTimePicker
      value={new Date(`${value || '2000-01-01'}T00:00:00`)}
      mode="date"
      display="default"
      maximumDate={new Date()}
      onChange={(event, date) => {
        if (event.type !== 'set' || !date) {
          onClose();
          return;
        }
        const year = String(date.getFullYear()).padStart(4, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        onConfirm(`${year}-${month}-${day}`);
      }}
    />
  );
}
