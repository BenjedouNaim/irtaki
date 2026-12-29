import { useEffect, useRef, useState } from 'react';
import { Text, View, ScrollView, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '@/shared/api/types';
import {
  REQUIRED_REPETITIONS,
  type SessionKind,
  type SessionTiming,
} from '@/shared/api/activities.client';
import { listSurahs } from '@/shared/api/quran.client';
import { useAuthStore } from '@/shared/auth';
import {
  Banner,
  Button,
  Icon,
  SkeletonLoader,
  TopBar,
} from '@/shared/components';
import { FullRing, RingArc } from '@/shared/components/ring';
import { arabicText } from '@/shared/theme/arabicText';
import { useThemeColors } from '@/shared/theme/colors';
import { rowStart } from '@/shared/theme/rtl';
import { fontFamilies, typography } from '@/shared/theme/typography';
import { surahName } from './ActivitySheets';
import { ManualSessionSheet } from './manual-session-sheet';
import { deadline } from './activity-deadline';
import { clockText, stopwatchText } from './session-time';
import {
  draftTiming,
  elapsedMilliseconds,
  matchesSession,
  useSessionDraft,
} from './session-draft';
import { useStudentActivities } from './useStudentActivities';

function RepetitionRing({ count }: { count: number }) {
  const colors = useThemeColors();
  const { width, height } = useWindowDimensions();
  const size = Math.min(width - 64, height * 0.33, 258);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLiveRegion="polite"
      accessibilityLabel="التكرار"
      accessibilityValue={{
        min: 0,
        max: REQUIRED_REPETITIONS,
        now: count,
        text: `${count} من ${REQUIRED_REPETITIONS}`,
      }}
      testID="session-repetition-ring"
      style={{
        width: size,
        height: size,
        alignSelf: 'center',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{ position: 'absolute', top: 0 }}
      >
        <FullRing size={size} thickness={13} color={colors.bgMuted} />
        <RingArc
          size={size}
          thickness={13}
          color={colors.textBrand}
          startAngle={0}
          sweepAngle={(count / REQUIRED_REPETITIONS) * 360}
        />
      </View>
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        className="items-center"
      >
        <Text
          testID="session-repetition-count"
          style={{
            fontSize: size * 0.32,
            lineHeight: size * 0.4,
            fontFamily: fontFamilies.semiBold,
            color: colors.textPrimary,
            fontVariant: ['tabular-nums'],
          }}
        >
          {count}
        </Text>
        <Text
          className={`${typography.headingMd} text-fg-secondary dark:text-fg-secondary-dark`}
        >
          من {REQUIRED_REPETITIONS}
        </Text>
      </View>
    </View>
  );
}

export function StudentSessionScreen({
  kind,
  date,
}: {
  kind: SessionKind;
  date: string;
}) {
  const router = useRouter();
  const userId = useAuthStore((s) => s.userId);
  const store = useSessionDraft((s) => s.draft);
  const draft =
    userId && matchesSession(store, { userId, date, kind }) ? store : null;
  const { query, mutation } = useStudentActivities();
  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    staleTime: Infinity,
  });
  const [now, setNow] = useState(Date.now);
  const [manual, setManual] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const repetition = kind === 'repetition';
  const label = repetition ? 'التكرار' : 'الحفظ';
  const activity = query.data;
  const range = activity?.memorization;
  const running = draft?.runningSince != null;
  const ready = draft?.finishedAt != null;
  const timezone =
    activity?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const validDay =
    activity?.date === date &&
    (now < deadline(date, timezone) ||
      (draft && draft.startedAt < deadline(date, timezone)));

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  async function save(timing: SessionTiming, showFullRing: boolean) {
    if (saving.current) return;
    saving.current = true;
    setError(null);
    const saved = mutation.mutateAsync({
      activity: kind,
      date,
      timing,
      ...(repetition ? { repetitions: REQUIRED_REPETITIONS } : {}),
    });
    try {
      await saved;
      if (showFullRing)
        await new Promise((resolve) => setTimeout(resolve, 400));
      useSessionDraft.getState().clear();
      router.dismissTo('/(app)/student');
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : 'تعذر تسجيل النشاط، يرجى المحاولة مرة أخرى',
      );
    } finally {
      saving.current = false;
    }
  }

  function finish() {
    const at = Date.now();
    const completed = useSessionDraft.getState().finish(at);
    const timing = completed && draftTiming(completed);
    if (timing) void save(timing, repetition);
  }

  function count() {
    const completed = useSessionDraft.getState().countOne(Date.now());
    const timing = completed && draftTiming(completed);
    if (timing) void save(timing, true);
  }

  function togglePause() {
    const at = Date.now();
    setNow(at);
    const state = useSessionDraft.getState();
    if (running) state.pause(at);
    else if (draft) state.resume(at);
    else if (userId) state.start({ userId, date, kind }, at);
  }

  const canComplete =
    validDay &&
    range &&
    (repetition
      ? range.hifdh?.completed &&
        range.repetition &&
        !range.repetition.completed
      : !range.completed && !range.hifdh?.completed);
  const showSession = Boolean(canComplete || mutation.isSuccess);
  const elapsed = draft ? elapsedMilliseconds(draft, now) : 0;

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar
        title={`جلسة ${label}`}
        onBack={() => router.dismissTo('/(app)/student')}
      />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: 12,
          gap: 16,
        }}
      >
        {query.isPending || surahs.isPending ? (
          <SkeletonLoader variant="card" />
        ) : !showSession || !range ? (
          <Banner
            tone="error"
            message={
              query.isError || surahs.isError
                ? 'تعذر تحميل الجلسة، يرجى المحاولة مرة أخرى'
                : 'لا توجد جلسة متاحة لهذا اليوم'
            }
          />
        ) : (
          <>
            {error && !manual && <Banner tone="error" message={error} />}
            <View className="rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark px-4 py-3 gap-2">
              <View className={`${rowStart} gap-3 items-center`}>
                <Icon name="book" tone="brand" size={28} />
                <View className="flex-1">
                  <Text
                    className={`${typography.headingLg} text-brand dark:text-brand-dark`}
                    style={arabicText}
                  >
                    سورة {surahName(surahs.data ?? [], range.from.surah)}
                  </Text>
                  <Text
                    className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
                    style={arabicText}
                  >
                    من الآية {range.from.ayah} إلى الآية {range.to.ayah}
                  </Text>
                  {repetition && (
                    <Text
                      className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                      style={arabicText}
                    >
                      في مجلس واحد
                    </Text>
                  )}
                </View>
              </View>
              {!repetition && draft && (
                <View className="items-center border-t border-line dark:border-line-dark py-5 gap-1">
                  <Text
                    className={`${typography.bodyMdMedium} text-brand dark:text-brand-dark`}
                  >
                    {running
                      ? 'جارٍ الحفظ'
                      : ready
                        ? 'انتهت الجلسة'
                        : 'متوقف مؤقتًا'}
                  </Text>
                  <Text
                    className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                  >
                    الوقت المستغرق
                  </Text>
                  <Text
                    testID="session-stopwatch"
                    className={`${typography.displayLg} text-fg dark:text-fg-dark`}
                    style={{
                      writingDirection: 'ltr',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {stopwatchText(elapsed)}
                  </Text>
                  <View
                    className={`${rowStart} w-full justify-between border-t border-line dark:border-line-dark pt-2 mt-2`}
                  >
                    <Text
                      className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                    >
                      وقت البدء
                    </Text>
                    <Text
                      className={`${typography.bodyMdMedium} text-fg dark:text-fg-dark`}
                      style={{
                        writingDirection: 'ltr',
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {clockText(draft.startedAt, timezone)}
                    </Text>
                  </View>
                </View>
              )}
            </View>
            {repetition && (
              <View className="flex-1 justify-center items-center gap-3 py-2">
                <RepetitionRing count={draft?.count ?? 0} />
                {draft && (
                  <Text
                    testID="session-stopwatch"
                    className={`${typography.headingMd} text-fg-secondary dark:text-fg-secondary-dark`}
                    style={{
                      writingDirection: 'ltr',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {stopwatchText(elapsed)}
                  </Text>
                )}
              </View>
            )}
            <View className="gap-3">
              {!ready && repetition && (
                <>
                  {running ? (
                    <Button
                      label="إيقاف مؤقت"
                      variant="outline"
                      onPress={togglePause}
                      testID="session-pause"
                      className="self-center"
                    />
                  ) : draft ? (
                    <Text
                      className={`${typography.bodyMdMedium} text-fg-secondary dark:text-fg-secondary-dark text-center`}
                    >
                      متوقف مؤقتًا
                    </Text>
                  ) : null}
                  <Button
                    label={
                      running
                        ? '\u2066+1\u2069 أضف تكرارًا'
                        : draft
                          ? 'استئناف التكرار'
                          : 'ابدأ التكرار'
                    }
                    accessibilityLabel={
                      running
                        ? 'أضف تكرارًا'
                        : draft
                          ? 'استئناف التكرار'
                          : 'ابدأ التكرار'
                    }
                    onPress={running ? count : togglePause}
                    testID={running ? 'session-count' : 'session-resume'}
                  />
                </>
              )}
              {!ready && !repetition && (
                <View className={`${rowStart} gap-3`}>
                  <Button
                    label={
                      running
                        ? 'إيقاف مؤقت'
                        : draft
                          ? 'استئناف الحفظ'
                          : 'ابدأ الحفظ'
                    }
                    variant="outline"
                    onPress={togglePause}
                    testID="session-pause"
                    className="flex-1"
                  />
                  {draft && (
                    <Button
                      label="تمّ الحفظ"
                      onPress={finish}
                      testID="session-finish"
                      className="flex-1"
                    />
                  )}
                </View>
              )}
              {ready && (
                <Button
                  label="إعادة المحاولة"
                  onPress={finish}
                  loading={mutation.isPending || mutation.isSuccess}
                  testID="session-retry"
                />
              )}
              <Button
                label={
                  repetition ? 'إتمام التكرار يدويًا' : 'إدخال الوقت يدويًا'
                }
                variant="ghost"
                disabled={mutation.isPending || mutation.isSuccess}
                testID="session-manual"
                onPress={() => {
                  setError(null);
                  setManual(true);
                }}
              />
            </View>
            {manual && (
              <ManualSessionSheet
                kind={kind}
                date={date}
                timezone={timezone}
                startedAt={draft?.startedAt}
                saving={mutation.isPending || mutation.isSuccess}
                error={error}
                onClose={() => setManual(false)}
                onSave={(timing) => void save(timing, false)}
              />
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
