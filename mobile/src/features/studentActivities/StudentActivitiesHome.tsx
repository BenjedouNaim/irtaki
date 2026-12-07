import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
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
import {
  EditMemorization,
  RevisionDetails,
  rangeText,
  segmentLabel,
  pageLabel,
  surahName,
} from './ActivitySheets';
import type {
  ActivityKind,
  MemorizationPortion,
  RevisionPortion,
} from '@/shared/api/activities.client';
export const ACTIVITY_CARD =
  'w-full rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark px-3 py-3 gap-2';
export function TaskTitle({
  title,
  icon,
  done,
  onToggle,
  disabled,
  completion,
}: {
  title: string;
  icon: IconName;
  done: boolean;
  onToggle?: () => void;
  disabled?: boolean;
  completion: string;
}) {
  const Status = onToggle ? Pressable : View;
  return (
    <View className={`${rowStart} items-center gap-2 justify-between`}>
      <View className="w-9 h-9 bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center rounded-full">
        <Icon name={icon} size={23} tone="brand" />
      </View>
      <Text
        className={`${typography.headingSm} flex-1 text-fg dark:text-fg-dark`}
        style={arabicText}
      >
        {title}
      </Text>
      <Status
        accessible={onToggle ? undefined : true}
        accessibilityRole={onToggle ? 'checkbox' : undefined}
        accessibilityLabel={
          onToggle ? title : done ? completion : `${title}، غير مكتمل`
        }
        accessibilityState={onToggle ? { checked: done, disabled } : undefined}
        disabled={disabled}
        onPress={onToggle}
        className={`${rowStart} items-center gap-1 min-h-12 px-1`}
      >
        {done && (
          <Text
            className={`${typography.bodySm} text-brand dark:text-brand-dark`}
            style={arabicText}
          >
            {completion}
          </Text>
        )}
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
  const { query, mutation } = useStudentActivities(),
    router = useRouter();
  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    staleTime: Infinity,
  });
  const [sheet, setSheet] = useState<'recent' | 'rotating' | null>(null);
  const [memoEdit, setMemoEdit] = useState<{
    date: string;
    memo: MemorizationPortion;
  } | null>(null);
  const data = query.data;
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
  const toggle = (activity: ActivityKind, completed: boolean) =>
    mutation.mutate({ date: data.date, activity, completed: !completed });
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
        disabled={mutation.isPending || !portion.ranges.length}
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
      <View className={`${rowStart} items-center gap-3`}>
        <View className="w-11 h-11 rounded-full bg-primary-subtle dark:bg-primary-subtle-dark items-center justify-center">
          <Icon name="book" tone="brand" />
        </View>
        <Text
          className={`${typography.headingLg} text-brand dark:text-brand-dark`}
        >
          ورد اليوم
        </Text>
      </View>
      {mutation.isError && (
        <Banner
          tone="error"
          message="تعذر تسجيل النشاط، يرجى المحاولة مرة أخرى"
        />
      )}
      {data.memorization && (
        <View className={ACTIVITY_CARD}>
          <TaskTitle
            title="الحفظ"
            icon="book"
            done={data.memorization.completed}
            disabled={mutation.isPending}
            onToggle={() =>
              toggle('memorization', data.memorization!.completed)
            }
            completion="تمّ الحفظ"
          />
          <View className="h-px bg-line dark:bg-line-dark" />
          <Text
            className={`${typography.headingLg} text-brand dark:text-brand-dark`}
            style={arabicText}
          >
            سورة {surahName(names, data.memorization.from.surah)}
          </Text>
          <View className={`${rowStart} items-center justify-between gap-2`}>
            <Text
              className={`${typography.bodyMd} flex-1 text-fg-secondary dark:text-fg-secondary-dark`}
              style={arabicText}
            >
              من الآية {data.memorization.from.ayah} إلى الآية{' '}
              {data.memorization.to.ayah}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                data.memorization &&
                setMemoEdit({ date: data.date, memo: data.memorization })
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
        </View>
      )}
      {revision('recent', 'مراجعة المحفوظ الحديث', data.recent)}
      {revision('rotating', 'مراجعة بقية المحفوظ', data.rotating)}
      {memoEdit && (
        <EditMemorization
          memo={memoEdit.memo}
          surahs={names}
          onClose={() => setMemoEdit(null)}
          onSave={async (end) => {
            await mutation.mutateAsync({
              date: memoEdit.date,
              activity: 'memorization',
              end_ayah: end,
            });
          }}
        />
      )}
      {(sheet === 'recent' || sheet === 'rotating') && (
        <RevisionDetails
          label={sheet === 'recent' ? 'المحفوظ الحديث' : 'بقية المحفوظ'}
          portion={data[sheet]}
          surahs={names}
          onClose={() => setSheet(null)}
        />
      )}
    </View>
  );
}
