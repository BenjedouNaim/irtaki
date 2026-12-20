import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Icon, type IconName } from '@/shared/components';
import { useAuthStore } from '@/shared/auth';
import type {
  MemorizationPortion,
  SessionKind,
} from '@/shared/api/activities.client';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import { arabicText } from '@/shared/theme/arabicText';
import { matchesSession, useSessionDraft } from './session-draft';

interface TaskRowProps {
  label: string;
  detail?: string;
  icon: IconName;
  status?: string;
  done?: boolean;
  locked?: boolean;
  action?: { label: string; press: () => void; testID: string };
}

function SessionTaskRow({
  label,
  detail,
  icon,
  status,
  done,
  locked,
  action,
}: TaskRowProps) {
  return (
    <View className={`${rowStart} min-h-12 items-center gap-2`}>
      <View className="w-9 h-9 bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center rounded-full">
        <Icon name={icon} size={22} tone="brand" />
      </View>
      <View className="flex-1 gap-0.5">
        <Text
          className={`${typography.headingSm} text-fg dark:text-fg-dark`}
          style={arabicText}
        >
          {label}
        </Text>
        {detail && (
          <Text
            className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
            style={arabicText}
          >
            {detail}
          </Text>
        )}
      </View>
      {action ? (
        <Button
          size="small"
          label={action.label}
          onPress={action.press}
          testID={action.testID}
        />
      ) : status ? (
        <View className={`${rowStart} items-center gap-1`}>
          {(done || locked) && (
            <Icon
              name={done ? 'circle-check' : 'lock'}
              size={18}
              tone={done ? 'brand' : 'secondary'}
            />
          )}
          <Text
            className={`${typography.bodySm} ${done ? 'text-brand dark:text-brand-dark' : 'text-fg-secondary dark:text-fg-secondary-dark'}`}
          >
            {status}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function MemorizationTaskRows({
  memo,
  date,
}: {
  memo: MemorizationPortion;
  date: string;
}) {
  const router = useRouter();
  const userId = useAuthStore((s) => s.userId);
  const draft = useSessionDraft((s) => s.draft);
  const forTask = (kind: SessionKind) =>
    userId && matchesSession(draft, { userId, date, kind }) ? draft : null;
  const hifdh = forTask('memorization');
  const repetition = forTask('repetition');
  const hifdhDone = memo.hifdh?.completed ?? memo.completed;
  const repetitionDone = memo.repetition?.completed ?? false;
  const legacy = memo.completed && !memo.repetition;

  function open(kind: SessionKind) {
    if (!userId) return;
    const key = { userId, date, kind };
    const store = useSessionDraft.getState();
    if (!matchesSession(store.draft, key)) store.start(key, Date.now());
    else if (kind === 'repetition') store.resume(Date.now());
    router.push({ pathname: '/(app)/student/session', params: { kind, date } });
  }

  return (
    <>
      <View className="h-px bg-line dark:bg-line-dark" />
      <SessionTaskRow
        label="الحفظ"
        icon="book"
        done={hifdhDone}
        status={hifdhDone ? 'تمّ الحفظ' : undefined}
        detail={
          hifdh && !hifdhDone
            ? hifdh.runningSince === null
              ? 'متوقف مؤقتًا'
              : 'جارٍ الحفظ'
            : undefined
        }
        action={
          !hifdhDone
            ? {
                label: hifdh ? 'متابعة الحفظ' : 'ابدأ الحفظ',
                press: () => open('memorization'),
                testID: 'open-hifdh-session',
              }
            : undefined
        }
      />
      <View className="h-px bg-line dark:bg-line-dark" />
      <SessionTaskRow
        label="التكرار"
        icon="repeat"
        done={repetitionDone}
        locked={!hifdhDone}
        detail={
          repetition && !repetitionDone
            ? `${repetition.count} من 50 · ${repetition.runningSince === null ? 'متوقف مؤقتًا' : 'جارٍ التكرار'}`
            : '50 مرة في مجلس واحد'
        }
        status={
          legacy
            ? 'غير مسجّل'
            : repetitionDone
              ? 'تمّ التكرار'
              : !hifdhDone
                ? 'بعد إتمام الحفظ'
                : undefined
        }
        action={
          hifdhDone && !repetitionDone && !legacy
            ? {
                label: repetition
                  ? repetition.runningSince === null &&
                    repetition.finishedAt === null
                    ? 'استئناف التكرار'
                    : 'متابعة التكرار'
                  : 'ابدأ التكرار',
                press: () => open('repetition'),
                testID: 'open-repetition-session',
              }
            : undefined
        }
      />
    </>
  );
}
