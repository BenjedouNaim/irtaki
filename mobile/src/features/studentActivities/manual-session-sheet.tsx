import { useState } from 'react';
import { Text, View } from 'react-native';
import { Banner, Button } from '@/shared/components';
import { ModalSheet } from '@/shared/components/ModalSheet';
import type {
  SessionKind,
  SessionTiming,
} from '@/shared/api/activities.client';
import { typography } from '@/shared/theme/typography';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { SessionTimeField } from './session-time-field';
import { clockText, durationText, manualTiming } from './session-time';

interface ManualSessionSheetProps {
  kind: SessionKind;
  date: string;
  timezone: string;
  startedAt?: number;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (timing: SessionTiming) => void;
}

export function ManualSessionSheet({
  kind,
  date,
  timezone,
  startedAt,
  saving,
  error,
  onClose,
  onSave,
}: ManualSessionSheetProps) {
  const [start, setStart] = useState(() =>
    clockText(startedAt ?? Date.now(), timezone),
  );
  const [end, setEnd] = useState(() => clockText(Date.now(), timezone));
  const timing = manualTiming(date, start, end, timezone, Date.now());
  const repetition = kind === 'repetition';

  return (
    <ModalSheet
      visible
      title={repetition ? 'إتمام التكرار يدويًا' : 'إدخال الوقت يدويًا'}
      onClose={onClose}
      testID="manual-session-sheet"
    >
      <View className="gap-3">
        {repetition && (
          <Text
            className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
            style={arabicText}
          >
            بعد إتمام 50 تكرارًا في مجلس واحد
          </Text>
        )}
        <SessionTimeField
          label="وقت البدء"
          value={start}
          onChange={setStart}
          testID="session-manual-start"
        />
        <SessionTimeField
          label="وقت الانتهاء"
          value={end}
          onChange={setEnd}
          testID="session-manual-end"
        />
        <View
          className={`${rowStart} justify-between border-t border-line dark:border-line-dark pt-3`}
        >
          <Text
            className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
          >
            المدة
          </Text>
          <Text
            className={`${typography.bodyMdMedium} text-fg dark:text-fg-dark`}
          >
            {timing ? durationText(timing.duration_seconds) : '—'}
          </Text>
        </View>
        {error && <Banner tone="error" message={error} />}
        {!timing && start !== end && (
          <Text
            className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
            style={arabicText}
          >
            اختر وقت انتهاء بعد وقت البدء وفي حدود اليوم.
          </Text>
        )}
        <Button
          label={repetition ? 'إتمام التكرار' : 'إتمام الحفظ'}
          testID="session-manual-save"
          loading={saving}
          disabled={!timing}
          onPress={() => timing && onSave(timing)}
        />
      </View>
    </ModalSheet>
  );
}
