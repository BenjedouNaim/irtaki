import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Icon } from '@/shared/components';
import { ModalSheet } from '@/shared/components/ModalSheet';
import { RepeatControl } from '@/features/progress/components/AyahRangePickerSheet';
import { SurahSearchList } from '@/features/progress/components/SurahSearchList';
import { useThemeColors } from '@/shared/theme/colors';
import { rowStart } from '@/shared/theme/rtl';
import { typography } from '@/shared/theme/typography';
import type {
  EditableCoverage,
  MemorizationPortion,
} from '@/shared/api/activities.client';
import type { SurahDto } from '@/shared/api/quran.client';
import {
  estimatedPageLabel,
  memorizationRangePageLabel,
  portionPages,
  suggestedEnd,
} from './activity-pages';

function AyahField({
  label,
  value,
  disabled,
  change,
  previous,
  next,
}: {
  label: string;
  value: string;
  disabled: boolean;
  change: (v: string) => void;
  previous?: number;
  next?: number;
}) {
  const colors = useThemeColors();
  return (
    <View className={`${rowStart} items-center gap-2`}>
      <Text className={`${typography.bodyMd} flex-1 text-fg dark:text-fg-dark`}>
        {label}
      </Text>
      <RepeatControl
        delta={-1}
        disabled={disabled || previous === undefined}
        onStep={() => change(String(previous))}
      />
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={(v) => change(v.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={3}
        editable={!disabled}
        className="w-16 h-12 rounded-md border border-line dark:border-line-dark bg-surface dark:bg-surface-dark text-center"
        style={{
          fontSize: 20,
          writingDirection: 'ltr',
          color: colors.textPrimary,
          includeFontPadding: false,
        }}
      />
      <RepeatControl
        delta={1}
        disabled={disabled || next === undefined}
        onStep={() => change(String(next))}
      />
    </View>
  );
}

export function EditMemorization({
  memo,
  coverage,
  hasTimer,
  surahs,
  onClose,
  onSave,
}: {
  memo: MemorizationPortion;
  coverage?: EditableCoverage;
  hasTimer: boolean;
  surahs: readonly SurahDto[];
  onClose: () => void;
  onSave: (end: number, from?: MemorizationPortion['from']) => Promise<void>;
}) {
  const [search, setSearch] = useState(false);
  const [chapter, setChapter] = useState(memo.from.surah);
  const [first, setFirst] = useState(String(memo.from.ayah));
  const [last, setLast] = useState(String(memo.to.ayah));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const locked = memo.completed || memo.hifdh.completed || !coverage;
  const choices = useMemo(() => {
    const known = new Set<number>();
    for (const { start_ordinal, end_ordinal } of [
      ...(coverage?.old ?? []),
      ...(coverage?.program ?? []),
    ])
      for (let i = start_ordinal; i <= end_ordinal; i++) known.add(i);
    return surahs.map((s) => ({
      surah: s,
      available: Array.from({ length: s.ayah_count }, (_, i) => i + 1).filter(
        (n) => !known.has(s.ordinal_offset + n),
      ),
    }));
  }, [coverage, surahs]);
  const current = choices.find((c) => c.surah.number === chapter);
  const available = current?.available ?? [];
  const offset = current?.surah.ordinal_offset ?? 0;
  const start = Number(first),
    end = Number(last);
  const changed = chapter !== memo.from.surah || start !== memo.from.ayah;
  function limit(n: number, choices: number[]) {
    let i = choices.indexOf(n);
    if (i < 0) return 0;
    while (choices[i + 1] === choices[i] + 1) i++;
    return choices[i];
  }
  const max = changed ? limit(start, available) : memo.max_end_ayah;
  const valid = !!max && end >= start && end <= max;
  function selectStart(text: string, choice = current) {
    setFirst(text);
    setError(false);
    const n = Number(text);
    if (!choice) return;
    const upper = limit(n, choice.available);
    if (upper)
      setLast(
        String(
          choice.surah.number === memo.from.surah && n === memo.from.ayah
            ? memo.to.ayah
            : suggestedEnd(choice.surah.ordinal_offset, n, upper),
        ),
      );
  }
  const message = error
    ? 'تعذّر حفظ المقطع. أعد فتح التعديل وحاول مجددًا.'
    : !max
      ? 'اختر آية بداية غير محفوظة من هذه السورة.'
      : !valid
        ? `اختر آخر آية بين ${start} و${max} دون تجاوز المحفوظ.`
        : changed
          ? estimatedPageLabel(portionPages(offset + start, offset + end))
          : memorizationRangePageLabel(memo, end);
  return (
    <ModalSheet
      visible
      tall={search}
      title={search ? 'اختر السورة' : 'تعديل ورد الحفظ'}
      onClose={() => (search ? setSearch(false) : onClose())}
      onDismiss={onClose}
    >
      {search ? (
        <SurahSearchList
          surahs={choices.filter((c) => c.available.length).map((c) => c.surah)}
          selectedSurahNumber={chapter}
          onSelectSurah={(s) => {
            if (s.number !== chapter) {
              const choice = choices.find((c) => c.surah.number === s.number)!;
              setChapter(s.number);
              selectStart(String(choice.available[0]), choice);
            }
            setSearch(false);
          }}
        />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-3 pb-3"
        >
          {locked ? (
            <Text
              className={`${typography.headingMd} text-center text-fg dark:text-fg-dark`}
            >
              سورة {current?.surah.name_ar} · من الآية {start}
            </Text>
          ) : (
            <>
              <Button
                label={`سورة ${current?.surah.name_ar}`}
                variant="outline"
                testID="memo-surah"
                trailingIcon={<Icon name="chevron-left" tone="brand" />}
                disabled={busy}
                onPress={() => setSearch(true)}
              />
              <AyahField
                label="أول آية"
                value={first}
                disabled={busy}
                change={selectStart}
                previous={available.filter((a) => a < start).at(-1)}
                next={available.find((a) => a > start)}
              />
            </>
          )}
          <AyahField
            label="آخر آية"
            value={last}
            disabled={busy || !max}
            previous={end > start ? Math.min(end - 1, max) : undefined}
            next={end < max ? Math.max(end + 1, start) : undefined}
            change={(v) => {
              setLast(v);
              setError(false);
            }}
          />
          <Text
            accessibilityLiveRegion="polite"
            className={`${typography.bodySm} min-h-12 text-center ${error || !valid ? 'text-fg-error dark:text-fg-warning-dark' : 'text-fg-secondary dark:text-fg-secondary-dark'}`}
          >
            {message}
            {changed && hasTimer && valid && !error
              ? '\nسيُصفّر مؤقّت الحفظ عند تغيير البداية.'
              : ''}
          </Text>
          <Button
            label="تأكيد"
            disabled={!valid}
            loading={busy}
            onPress={() => {
              setBusy(true);
              void onSave(
                end,
                changed ? { surah: chapter, ayah: start } : undefined,
              )
                .then(onClose, () => setError(true))
                .finally(() => setBusy(false));
            }}
          />
        </ScrollView>
      )}
    </ModalSheet>
  );
}
