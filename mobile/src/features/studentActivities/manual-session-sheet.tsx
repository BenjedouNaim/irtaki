import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/shared/components';
import { ModalSheet } from '@/shared/components/ModalSheet';
import type {
  SessionKind,
  SessionTiming,
} from '@/shared/api/activities.client';
import { typography } from '@/shared/theme/typography';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { SessionTimeField } from './session-time-field';
import { clockText, durationText, validateManualTiming } from './session-time';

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
  const { timing, message } = validateManualTiming(
    date,
    start,
    end,
    timezone,
    Date.now(),
  );
  const feedback = error || (start !== end ? message : null);
  const repetition = kind === 'repetition';

  return (
    <ModalSheet
      visible
      title={repetition ? 'إتمام التكرار يدويًا' : 'إدخال الوقت يدويًا'}
      onClose={onClose}
      testID="manual-session-sheet"
    >
      <View className="gap-3 pb-3">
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
        {/* Android measures the sheet on open. Share space for duration and feedback. */}
        <View className="border-t border-line dark:border-line-dark pt-3">
          <View className="min-h-12 justify-center">
            {feedback ? (
              <Text
                accessibilityLiveRegion="polite"
                className={`${typography.bodySm} text-fg-error dark:text-fg-warning-dark`}
                style={arabicText}
              >
                {feedback}
              </Text>
            ) : (
              <View className={`${rowStart} justify-between`}>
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
            )}
          </View>
        </View>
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
