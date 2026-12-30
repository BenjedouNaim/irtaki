import { EditMemorization } from './EditMemorization';
import React, { useState } from 'react';
import { Button, ConfirmationDialog } from '@/shared/components';
import { useThemeColors } from '@/shared/theme/colors';
import {
  deadline,
  mandatoryComplete,
  countdown,
  shiftDay,
} from './activity-deadline';
import { weekday } from './activity-history-copy';
import { sessionDate } from './session-time';
import { useSessionDraft } from './session-draft';
import {
  useWindowDimensions,
  Linking,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Icon, type IconName } from '@/shared/components/Icon';
import { Banner } from '@/shared/components/Banner';
import { SkeletonLoader } from '@/shared/components/SkeletonLoader';
import { listSurahs } from '@/shared/api/quran.client';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import { arabicText } from '@/shared/theme/arabicText';

import { useStudentActivities } from './useStudentActivities';
import { MemorizationTaskRows } from './memorization-task-rows';
import { tafsirReaderUrl } from './tafsir-reader';
import { dailyWhatsAppMessage } from './whatsapp-summary';
import {
  RevisionDetails,
  rangeText,
  segmentLabel,
  pageLabel,
  surahName,
} from './ActivitySheets';
import type {
  MemorizationPortion,
  RevisionPortion,
} from '@/shared/api/activities.client';
import { memorizationRangePageLabel } from './activity-pages';
export const ACTIVITY_CARD =
  'w-full rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark px-3 py-3 gap-2';
export function TaskTitle({
  title,
  detail,
  icon,
  done,
  onToggle,
  disabled,
  completion,
  action,
}: {
  title: string;
  detail?: string;
  icon: IconName;
  done: boolean;
  onToggle?: () => void;
  disabled?: boolean;
  completion?: string;
  action?: React.ReactNode;
}) {
  const Status = onToggle ? Pressable : View;
  return (
    <View className={`${rowStart} items-center gap-2 justify-between`}>
      <View className="w-9 h-9 bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center rounded-full">
        <Icon name={icon} size={23} tone="brand" />
      </View>
      <View className="flex-1">
        <Text
          className={`${typography.headingSm} text-fg dark:text-fg-dark`}
          style={arabicText}
        >
          {title}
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
      {action}
      <Status
        accessible={onToggle ? undefined : true}
        accessibilityRole={onToggle ? 'checkbox' : undefined}
        accessibilityLabel={
          onToggle ? title : done ? completion : `${title}، غير مكتمل`
        }
        accessibilityHint={onToggle ? detail : undefined}
        accessibilityState={onToggle ? { checked: done, disabled } : undefined}
        disabled={disabled}
        onPress={onToggle}
        className={`${rowStart} items-center gap-1 min-h-12 px-1`}
      >
        {done && completion ? (
          <Text
            className={`${typography.bodySm} text-brand dark:text-brand-dark`}
            style={arabicText}
          >
            {completion}
          </Text>
        ) : null}
        <View
          className={`w-6 h-6 items-center justify-center border-2 ${done ? 'bg-primary border-line-brand rounded-full' : 'border-line-strong dark:border-line-dark rounded-md'}`}
        >
          {done && <Icon name="check" size={16} tone="on-primary" />}
        </View>
      </Status>
    </View>
  );
}
export function StudentActivitiesHome() {
  const { query, mutation, now, me } = useStudentActivities(),
    router = useRouter();

  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    staleTime: Infinity,
  });
  const [sheet, setSheet] = useState<'recent' | 'rotating' | null>(null);
  const [shareError, setShareError] = useState(false);
  const [tafsirError, setTafsirError] = useState(false);
  const [memoEdit, setMemoEdit] = useState<{
    date: string;
    memo: MemorizationPortion;
  } | null>(null);
  const data = query.data;
  const hasTimer = useSessionDraft(
    (s) =>
      s.draft?.kind === 'memorization' &&
      s.draft.date === data?.date &&
      s.draft.userId === me.data?.id,
  );
  const colors = useThemeColors();
  const { width, fontScale } = useWindowDimensions();
  const compactShare = width / fontScale < 380;
  const [confirm, setConfirm] = useState<string | null>(null);
  const names = surahs.data ?? [];
  if (query.isPending || surahs.isPending)
    return <SkeletonLoader variant="card" />;
  if (query.isError || !data || surahs.isError)
    return (
      <Banner
        tone="error"
        message="تعذر تحميل ورد اليوم، يرجى المحاولة مرة أخرى"
        onRetry={() => {
          void query.refetch();
          void surahs.refetch();
        }}
      />
    );
  const left = deadline(data.date, data.timezone) - now;
  const expired = left <= 0;
  const complete = mandatoryComplete(data);
  const canAdvance =
    complete && !expired && data.date < sessionDate(now, data.timezone);
  const nextDay = weekday(shiftDay(data.date, 1));
  const status = countdown(left, complete);
  const tint = {
    success: colors.textBrand,
    warning: colors.textWarning,
    error: colors.textError,
    secondary: colors.textSecondary,
  }[status.tone];
  const toggle = (
    activity: 'recent' | 'rotating' | 'tafsir',
    completed: boolean,
  ) => mutation.mutate({ date: data.date, activity, completed: !completed });
  const memorization = data.memorization;
  const pageEstimate =
    memorization &&
    memorizationRangePageLabel(memorization, memorization.to.ayah);
  const tafsir = memorization?.tafsir;
  const openTafsir = async (start: MemorizationPortion['from']) => {
    setTafsirError(false);
    try {
      await Linking.openURL(tafsirReaderUrl(start));
    } catch {
      setTafsirError(true);
    }
  };
  const shareToday = async () => {
    setShareError(false);
    const text = encodeURIComponent(dailyWhatsAppMessage(data, names, me.data));
    const destination =
      Platform.OS === 'web' ? 'https://wa.me/' : 'whatsapp://send';
    try {
      await Linking.openURL(`${destination}?text=${text}`);
    } catch {
      setShareError(true);
    }
  };
  const revision = (
    kind: 'recent' | 'rotating',
    title: string,
    portion: RevisionPortion & { completed: boolean },
  ) => (
    <View className={ACTIVITY_CARD}>
      <TaskTitle
        title={title}
        icon="layers"
        done={portion.completed}
        disabled={expired || mutation.isPending || !portion.ranges.length}
        onToggle={() => toggle(kind, portion.completed)}
        completion="تمّت المراجعة"
      />
      <View className="h-px bg-line dark:bg-line-dark" />
      <Pressable
        accessibilityRole="button"
        onPress={() => setSheet(kind)}
        disabled={!portion.ranges.length}
        className={`${rowStart} items-center justify-between gap-2 py-2`}
      >
        <Text
          className={`${typography.bodyMd} flex-1 text-fg-secondary dark:text-fg-secondary-dark`}
          style={arabicText}
        >
          {portion.ranges.length === 0
            ? 'لا يوجد ورد مراجعة اليوم'
            : portion.ranges.length === 1
              ? rangeText(portion.ranges[0], names)
              : `${segmentLabel(portion.ranges.length)} · ${pageLabel(portion.pages)}`}
        </Text>
        {portion.ranges.length > 0 && (
          <Icon name="chevron-left" tone="brand" size={22} />
        )}
      </Pressable>
      {kind === 'rotating' && (
        <>
          <View className="h-px bg-line dark:bg-line-dark" />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(app)/student/revision-cycle')}
            className={`${rowStart} items-center gap-1 py-2`}
          >
            <Text
              className={`${typography.bodyMdMedium} text-brand dark:text-brand-dark`}
            >
              دورة المراجعة
            </Text>
            <Icon name="chevron-left" tone="brand" size={20} />
          </Pressable>
        </>
      )}
    </View>
  );
  return (
    <View className="gap-4">
      <View className={`${rowStart} items-center justify-between gap-2`}>
        <View className={`${rowStart} flex-1 items-center gap-2`}>
          <View className="w-11 h-11 rounded-full bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center">
            <Icon name="book" tone="brand" />
          </View>
          <View className="shrink">
            <Text
              accessibilityRole="header"
              className={`${typography.headingLg} text-brand dark:text-brand-dark`}
            >
              ورد {weekday(data.date)}
            </Text>
            <View
              className={`${rowStart} gap-1 items-center ${status.tone === 'error' ? 'dark:bg-error-subtle rounded-sm px-1' : ''}`}
            >
              <Icon
                name={complete ? 'check' : 'clock'}
                size={15}
                tintColor={tint}
              />
              <Text
                numberOfLines={expired ? undefined : 1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[arabicText, { color: tint }]}
                className={`${typography.bodySm} shrink`}
              >
                {status.text}
              </Text>
            </View>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="مشاركة على واتساب"
          onPress={shareToday}
          className={`${rowStart} min-h-11 min-w-11 items-center justify-center gap-1 rounded-md border-[1.5px] border-line-brand dark:border-line-brand-dark px-2 py-1 active:bg-primary-subtle dark:active:bg-primary-subtle-dark`}
        >
          <Icon name="whatsapp" size={21} tone="brand" />
          {!compactShare && (
            <Text
              className={`${typography.labelLg} text-brand dark:text-brand-dark`}
              style={arabicText}
            >
              مشاركة
            </Text>
          )}
        </Pressable>
      </View>
      {canAdvance && (
        <Button
          label={`الانتقال إلى ورد ${nextDay}`}
          onPress={() => setConfirm(data.date)}
          disabled={mutation.isPending}
        />
      )}
      {expired && (
        <Button
          label="ترك الجلسة والانتقال إلى الورد التالي"
          onPress={() => setConfirm(data.date)}
        />
      )}
      {confirm === data.date && (canAdvance || expired) && (
        <ConfirmationDialog
          visible
          weight="standard"
          title={`الانتقال إلى ورد ${nextDay}؟`}
          message={
            expired
              ? 'ستفقد الجلسة غير المحفوظة ولن تتمكّن من العودة إليها.'
              : 'لن تتمكّن من العودة لتعديل ورد ' +
                weekday(data.date) +
                ' بعد الانتقال.'
          }
          confirmLabel="الانتقال"
          cancelLabel="رجوع"
          loading={mutation.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            if (expired) useSessionDraft.getState().clear();
            else mutation.mutate({ activity: 'advance', date: data.date });
          }}
        />
      )}
      {shareError && (
        <Banner
          tone="error"
          message="تعذّر فتح واتساب. تأكّد من تثبيته وحاول مجددًا."
        />
      )}
      {mutation.isError && (
        <Banner
          tone="error"
          message="تعذر تسجيل النشاط، يرجى المحاولة مرة أخرى"
        />
      )}
      {memorization && (
        <View className={ACTIVITY_CARD}>
          <Text
            className={`${typography.headingLg} text-brand dark:text-brand-dark`}
            style={arabicText}
          >
            سورة {surahName(names, memorization.from.surah)}
          </Text>
          <View className={`${rowStart} items-center justify-between gap-2`}>
            <Text
              className={`${typography.bodyMd} flex-1 text-fg-secondary dark:text-fg-secondary-dark`}
              style={arabicText}
            >
              من الآية {memorization.from.ayah} إلى الآية {memorization.to.ayah}
              {pageEstimate ? ` · ${pageEstimate}` : null}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={expired}
              onPress={() =>
                setMemoEdit({ date: data.date, memo: memorization })
              }
              className={`${rowStart} items-center gap-1 min-h-12`}
            >
              <Icon name="pen" size={19} tone="brand" />
              <Text
                className={`${typography.bodyMdMedium} text-brand dark:text-brand-dark`}
              >
                تعديل
              </Text>
            </Pressable>
          </View>
          <MemorizationTaskRows memo={memorization} date={data.date} />
          <View className="h-px bg-line dark:bg-line-dark" />
          <TaskTitle
            title="التفسير"
            detail="اختياري"
            icon="file-text"
            done={tafsir?.completed ?? false}
            disabled={expired || !tafsir || mutation.isPending}
            onToggle={() => toggle('tafsir', tafsir?.completed ?? false)}
            action={
              <Pressable
                accessibilityRole="link"
                accessibilityHint="يفتح المختصر في التفسير في المتصفح"
                onPress={() => void openTafsir(memorization.from)}
                className={`${rowStart} min-h-11 items-center justify-center gap-1.5 rounded-sm border border-line-brand dark:border-line-brand-dark px-2.5 py-1 active:bg-primary-subtle dark:active:bg-primary-subtle-dark`}
              >
                <Text
                  className={`${typography.labelMd} text-brand dark:text-brand-dark`}
                  style={arabicText}
                >
                  اقرأ التفسير
                </Text>
                <Icon name="external-link" size={16} tone="brand" />
              </Pressable>
            }
          />
          {tafsirError && (
            <Banner tone="error" message="تعذّر فتح التفسير. حاول مجددًا." />
          )}
        </View>
      )}
      {revision('recent', 'مراجعة المحفوظ الجديد', data.recent)}
      {revision('rotating', 'مراجعة بقية المحفوظ', data.rotating)}
      {memoEdit && memoEdit.date === data.date && !expired && (
        <EditMemorization
          memo={memoEdit.memo}
          coverage={data.coverage}
          hasTimer={hasTimer}
          surahs={names}
          onClose={() => setMemoEdit(null)}
          onSave={async (end, from) => {
            await mutation.mutateAsync({
              date: memoEdit.date,
              activity: 'memorization',
              end_ayah: end,
              ...(from && { surah: from.surah, start_ayah: from.ayah }),
            });
            const store = useSessionDraft.getState();
            if (
              from &&
              store.draft?.date === memoEdit.date &&
              store.draft.kind === 'memorization' &&
              store.draft.userId === me.data?.id
            )
              store.clear();
          }}
        />
      )}
      {(sheet === 'recent' || sheet === 'rotating') && (
        <RevisionDetails
          label={sheet === 'recent' ? 'المحفوظ الجديد' : 'بقية المحفوظ'}
          portion={data[sheet]}
          surahs={names}
          onClose={() => setSheet(null)}
        />
      )}
    </View>
  );
}
