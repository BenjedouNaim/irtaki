import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { ModalSheet } from '@/shared/components/ModalSheet';
import { Button } from '@/shared/components/Button';
import { Banner } from '@/shared/components/Banner';
import { RepeatControl } from '@/features/progress/components/AyahRangePickerSheet';
import { useThemeColors } from '@/shared/theme/colors';
import { typography } from '@/shared/theme/typography';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { formatArabicCount } from '@/shared/utils/format';
import type {
  RevisionPortion,
  MemorizationPortion,
} from '@/shared/api/activities.client';
import type { SurahDto } from '@/shared/api/quran.client';
import { memorizationRangePageLabel } from './activity-pages';
export const surahName = (surahs: readonly SurahDto[], n: number) =>
  surahs.find((s) => s.number === n)?.name_ar ?? String(n);
export const segmentLabel = (count: number) =>
  formatArabicCount(count, {
    zero: 'لا مقاطع',
    one: 'مقطع واحد',
    two: 'مقطعان',
    few: 'مقاطع',
    many: 'مقطعًا',
  });
export const pageLabel = (pages: number) => {
  const value = Number(pages.toFixed(1));
  if (value > 0 && value < 1) return 'أقل من صفحة';
  if (!Number.isInteger(value)) return `نحو ${value} صفحة`;
  return `نحو ${formatArabicCount(value, {
    zero: '0 صفحة',
    one: 'صفحة واحدة',
    two: 'صفحتين',
    few: 'صفحات',
    many: 'صفحة',
  })}`;
};
export const rangeText = (
  range: RevisionPortion['ranges'][number],
  surahs: readonly SurahDto[],
) =>
  range.from.surah === range.to.surah
    ? `سورة ${surahName(surahs, range.from.surah)}، من الآية ${range.from.ayah} إلى الآية ${range.to.ayah}`
    : `من ${surahName(surahs, range.from.surah)}، الآية ${range.from.ayah}\nإلى ${surahName(surahs, range.to.surah)}، الآية ${range.to.ayah}`;
export function RevisionDetails({
  portion,
  label,
  surahs,
  onClose,
}: {
  portion: RevisionPortion;
  label: string;
  surahs: readonly SurahDto[];
  onClose: () => void;
}) {
  const List = portion.ranges.length > 4 ? ScrollView : View;
  return (
    <ModalSheet
      visible
      title="تفاصيل المراجعة"
      onClose={onClose}
      tall={portion.ranges.length > 4}
    >
      <View className={`${rowStart} items-center justify-between gap-3 mb-3`}>
        <Text className={`${typography.headingMd} text-fg dark:text-fg-dark`}>
          {label}
        </Text>
        <Text
          className={`${typography.bodySm} text-brand dark:text-brand-dark bg-primary-subtle dark:bg-primary-subtle-dark px-3 py-1 rounded-full`}
        >
          {pageLabel(portion.pages)}
        </Text>
      </View>
      <List style={portion.ranges.length > 4 ? { flex: 1 } : undefined}>
        {portion.ranges.length === 0 ? (
          <Text className={`${typography.bodyMd} text-fg-secondary text-right`}>
            لا يوجد ورد مراجعة
          </Text>
        ) : (
          portion.ranges.map((r, i) => (
            <View
              key={i}
              className={`${rowStart} items-start gap-3 py-3 ${i ? 'border-t border-line dark:border-line-dark' : ''}`}
            >
              <View className="w-8 h-8 rounded-md bg-muted dark:bg-muted-dark items-center justify-center">
                <Text
                  className={`${typography.labelLg} text-fg dark:text-fg-dark`}
                >
                  {i + 1}
                </Text>
              </View>
              <View className="flex-1 gap-1">
                <Text
                  className={`${typography.headingMd} text-fg dark:text-fg-dark`}
                  style={arabicText}
                >
                  {r.from.surah === r.to.surah
                    ? `سورة ${surahName(surahs, r.from.surah)}`
                    : `${surahName(surahs, r.from.surah)} — ${surahName(surahs, r.to.surah)}`}
                </Text>
                <Text
                  className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
                  style={arabicText}
                >
                  {r.from.surah === r.to.surah
                    ? `من الآية ${r.from.ayah} إلى الآية ${r.to.ayah}`
                    : rangeText(r, surahs)}
                </Text>
              </View>
            </View>
          ))
        )}
      </List>
    </ModalSheet>
  );
}
const rules = [
  ['4 أحزاب أو أقل', 'يوم واحد'],
  ['أكثر من 4 إلى 10 أحزاب', 'يومان'],
  ['أكثر من 10 إلى 20 حزبًا', '3 أيام'],
  ['أكثر من 20 إلى 30 حزبًا', '4 أيام'],
  ['أكثر من 30 إلى 45 حزبًا', '5 أيام'],
  ['أكثر من 45 حزبًا', '6 أيام'],
];
export function RevisionHelp({ onClose }: { onClose: () => void }) {
  return (
    <ModalSheet visible title="كيف تُقسّم المراجعة؟" onClose={onClose} tall>
      <ScrollView className="flex-1" contentContainerStyle={{ gap: 14 }}>
        <Text
          className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
          style={arabicText}
        >
          تُحدّد مدة الدورة حسب مقدار محفوظك في البرنامج.
        </Text>
        <View className="border border-line dark:border-line-dark rounded-lg overflow-hidden">
          <View className={`${rowStart} bg-primary items-center p-3 gap-2`}>
            <Text
              className={`${typography.labelMd} flex-[2] text-white text-right`}
            >
              مقدار المحفوظ
            </Text>
            <Text
              className={`${typography.labelMd} flex-1 text-white text-center`}
            >
              مدة الدورة
            </Text>
          </View>
          {rules.map(([range, days]) => (
            <View
              key={range}
              className={`${rowStart} items-center border-t border-line dark:border-line-dark p-2 gap-2 bg-canvas dark:bg-canvas-dark`}
            >
              <Text
                className={`${typography.bodySm} flex-[2] text-fg dark:text-fg-dark text-right`}
              >
                {range}
              </Text>
              <Text
                className={`${typography.bodySm} flex-1 text-fg dark:text-fg-dark text-center`}
              >
                {days}
              </Text>
            </View>
          ))}
        </View>
        <Text
          className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
          style={arabicText}
        >
          تُراجع آخر 10 صفحات من محفوظك الحديث يوميًا خارج هذه الدورة، ويُضاف
          إليها الحفظ الجديد حتى بداية الدورة التالية.
        </Text>
      </ScrollView>
      <Button label="فهمت" onPress={onClose} />
    </ModalSheet>
  );
}
function MemoEditor({
  memo,
  surahs,
  onSave,
  onClose,
}: {
  memo: MemorizationPortion;
  surahs: readonly SurahDto[];
  onSave: (end: number) => Promise<void>;
  onClose: () => void;
}) {
  const colors = useThemeColors(),
    [value, setValue] = useState(String(memo.to.ayah)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const n = Number(value),
    valid =
      /^\d+$/.test(value) && n >= memo.from.ayah && n <= memo.max_end_ayah;
  const pageEstimate = valid && memorizationRangePageLabel(memo, n);
  const step = (delta: number) =>
    setValue((current) =>
      String(
        Math.min(
          memo.max_end_ayah,
          Math.max(memo.from.ayah, (Number(current) || memo.from.ayah) + delta),
        ),
      ),
    );
  return (
    <View className="gap-4">
      <Text
        className={`${typography.headingLg} text-fg dark:text-fg-dark text-center`}
      >
        سورة {surahName(surahs, memo.from.surah)}
      </Text>
      <View
        className={`${rowStart} rounded-lg border border-line dark:border-line-dark p-3 items-center gap-2`}
      >
        <View className="flex-1 items-center gap-2">
          <Text className={`${typography.bodyMd} text-fg dark:text-fg-dark`}>
            من الآية
          </Text>
          <Text className={`${typography.headingXl} text-fg dark:text-fg-dark`}>
            {memo.from.ayah}
          </Text>
        </View>
        <View className="self-stretch w-px bg-line dark:bg-line-dark" />
        <View className="flex-[2] items-center gap-2">
          <Text className={`${typography.bodyMd} text-fg dark:text-fg-dark`}>
            إلى الآية
          </Text>
          <View className={`${rowStart} items-center gap-1 w-full`}>
            <RepeatControl
              delta={-1}
              disabled={busy || n <= memo.from.ayah}
              onStep={step}
            />
            <TextInput
              value={value}
              onChangeText={(v) => setValue(v.replace(/[^0-9]/g, ''))}
              className="flex-1 min-w-0 border border-line dark:border-line-dark rounded-md bg-surface dark:bg-surface-dark text-fg dark:text-fg-dark text-center h-12"
              style={{
                fontSize: 20,
                writingDirection: 'ltr',
                includeFontPadding: false,
                color: colors.textPrimary,
              }}
              keyboardType="number-pad"
              editable={!busy}
              maxLength={3}
              accessibilityLabel="آخر آية"
            />
            <RepeatControl
              delta={1}
              disabled={busy || n >= memo.max_end_ayah}
              onStep={step}
            />
          </View>
        </View>
      </View>
      {pageEstimate && (
        <Text
          className={`${typography.bodySm} text-center text-fg-secondary dark:text-fg-secondary-dark`}
        >
          {pageEstimate}
        </Text>
      )}
      {error && (
        <Banner
          tone="error"
          message="تعذر حفظ التعديل، يرجى المحاولة مرة أخرى"
        />
      )}
      <Button
        label="تأكيد"
        disabled={!valid}
        loading={busy}
        onPress={() => {
          setBusy(true);
          setError(false);
          void onSave(n)
            .then(onClose, () => setError(true))
            .finally(() => setBusy(false));
        }}
      />
    </View>
  );
}
export function EditMemorization({
  memo,
  surahs,
  onClose,
  onSave,
}: {
  memo: MemorizationPortion;
  surahs: readonly SurahDto[];
  onClose: () => void;
  onSave: (end: number) => Promise<void>;
}) {
  return (
    <ModalSheet visible title="تعديل ورد الحفظ" onClose={onClose}>
      <MemoEditor
        memo={memo}
        surahs={surahs}
        onClose={onClose}
        onSave={onSave}
      />
    </ModalSheet>
  );
}
