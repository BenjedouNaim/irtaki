import { arabicText } from '@/shared/theme/arabicText';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { StepTitle } from './OnboardingLayout';
import { ModalSheet } from '@/shared/components/ModalSheet';
import { Button } from '@/shared/components/Button';
import { Banner } from '@/shared/components/Banner';
import { AyahRangePickerSheet } from '@/features/progress/components/AyahRangePickerSheet';
import { HizbBoundaryDto, SurahDto } from '@/shared/api/quran.client';
import {
  Interval,
  clearWithin,
  formatInterval,
  fullySelected,
  intersects,
  normalize,
  toInterval,
  within,
} from '../utils/coverageSelection';
import { typography } from '@/shared/theme/typography';
import { useThemeColors } from '@/shared/theme/colors';
import { rowStart } from '@/shared/theme/rtl';

const OVERLAP = 'يتداخل المقطع مع المحفوظ القديم. يرجى اختيار مقطع آخر.';
const EMPTY: readonly Interval[] = [];

export function MemorizationSelection({
  program,
  value,
  excludedCoverage = EMPTY,
  onChange,
  surahs,
  hizbs,
  showHint,
  onDismissHint,
  onNext,
  final,
  nextLabel,
  loading,
  error,
}: {
  program: boolean;
  value: Interval[];
  excludedCoverage?: readonly Interval[];
  onChange: (ranges: Interval[]) => void;
  surahs: SurahDto[];
  hizbs: HizbBoundaryDto[];
  showHint: boolean;
  onDismissHint: () => void;
  onNext: () => void;
  final: boolean;
  nextLabel?: string;
  loading: boolean;
  error?: string;
}) {
  const colors = useThemeColors();
  const [help, setHelp] = useState(false);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [partial, setPartial] = useState<{
    hizb: number;
    bounds: Interval;
  } | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const old = excludedCoverage;
  const overlapMessage = program
    ? OVERLAP
    : 'يتداخل المقطع مع المحفوظ في البرنامج. يرجى اختيار مقطع آخر.';
  const sorted = [...hizbs].sort((a, b) => a.hizb_number - b.hizb_number);
  const add = (range: Interval) => {
    if (old.some((r) => intersects(r, range))) {
      setWarning(overlapMessage);
      return false;
    }
    setWarning(null);
    onChange(normalize([...value, range]));
    return true;
  };
  const toggle = (hizb: number, bounds: Interval) => {
    if (loading) return;
    setWarning(null);
    if (fullySelected(value, bounds)) {
      onChange(clearWithin(value, bounds));
      return;
    }
    if (within(value, bounds).length) {
      setPartial({ hizb, bounds });
      return;
    }
    if (old.some((range) => intersects(range, bounds))) {
      setWarning(overlapMessage);
      return;
    }
    add(bounds);
  };
  const rows = Array.from({ length: Math.ceil(sorted.length / 6) }, (_, i) =>
    sorted.slice(i * 6, i * 6 + 6),
  );
  const renderSegments = (
    ranges: readonly Interval[],
    bounds: Interval,
    color: string,
  ) =>
    within(ranges, bounds).map((range, i) => {
      const size = bounds.end_ordinal - bounds.start_ordinal + 1;
      return (
        <View
          key={i}
          style={{
            position: 'absolute',
            start: `${((range.start_ordinal - bounds.start_ordinal) / size) * 100}%`,
            width: `${((range.end_ordinal - range.start_ordinal + 1) / size) * 100}%`,
            height: 6,
            bottom: 0,
            backgroundColor: color,
          }}
        />
      );
    });
  return (
    <View className="flex-1">
      <ScrollView
        testID="memorization-scroll"
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: 12, gap: 16 }}
      >
        <StepTitle
          title={program ? 'المحفوظ في البرنامج' : 'المحفوظ القديم'}
          icon="book"
          subtitle={
            program
              ? 'حدّد ما حفظته منذ التحاقك ببرنامج ارتق.'
              : 'حدّد ما حفظته قبل الالتحاق ببرنامج ارتق.'
          }
          onHelp={() => setHelp(true)}
        />
        <View className="gap-1.5" testID="memorization-grid">
          {rows.map((row, i) => (
            <View key={i} className={`${rowStart} gap-1.5`}>
              {row.map((h) => {
                const bounds = toInterval({ from: h.start, to: h.end }, surahs);
                const full = fullySelected(value, bounds);
                const selected = within(value, bounds);
                const locked = fullySelected(old, bounds);
                const prior = within(old, bounds);
                const state = locked
                  ? program
                    ? 'محفوظ قديم'
                    : 'محفوظ في البرنامج'
                  : full
                    ? 'محدد بالكامل'
                    : selected.length
                      ? 'محدد جزئياً'
                      : prior.length
                        ? program
                          ? 'محفوظ قديم جزئي'
                          : 'محفوظ في البرنامج جزئيًا'
                        : 'غير محدد';
                const background = locked
                  ? colors.bgMuted
                  : full
                    ? colors.bgPrimary
                    : selected.length
                      ? colors.bgPrimarySubtle
                      : colors.bgSurface;
                return (
                  <Pressable
                    key={h.hizb_number}
                    testID={`hizb-${h.hizb_number}`}
                    accessibilityRole="button"
                    accessibilityLabel={`الحزب ${h.hizb_number}، ${state}`}
                    accessibilityState={{
                      disabled: locked || loading,
                      selected: full || selected.length > 0,
                    }}
                    disabled={locked || loading}
                    hitSlop={2}
                    onPress={() => toggle(h.hizb_number, bounds)}
                    className="flex-1 min-h-[44px] rounded-sm overflow-hidden items-center justify-center border"
                    style={{
                      direction: 'rtl',
                      backgroundColor: background,
                      borderColor: full
                        ? colors.bgPrimary
                        : selected.length
                          ? colors.borderBrand
                          : colors.borderDefault,
                    }}
                  >
                    <Text
                      className={`${typography.labelLg}`}
                      style={{
                        color: locked
                          ? colors.textSecondary
                          : full
                            ? colors.textOnPrimary
                            : colors.textPrimary,
                      }}
                    >
                      {h.hizb_number}
                    </Text>
                    {!locked &&
                      !full &&
                      (prior.length > 0 || selected.length > 0) && (
                        <View
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            height: 6,
                            direction: 'rtl',
                            backgroundColor: colors.bgMuted,
                          }}
                        >
                          {renderSegments(prior, bounds, colors.textTertiary)}
                          {renderSegments(selected, bounds, colors.bgPrimary)}
                        </View>
                      )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      <View
        className="gap-3 pt-3 pb-5 bg-canvas dark:bg-canvas-dark"
        testID="memorization-actions"
      >
        {(warning || error) && (
          <Banner
            tone="error"
            icon="alert"
            message={warning || error!}
            testID="memorization-error"
          />
        )}
        <Button
          label="+ إضافة مقطع من الآيات"
          variant="outline"
          disabled={loading}
          onPress={() => setRangeOpen(true)}
          testID="open-ayah-range"
        />
        <Button
          label={nextLabel ?? (final ? 'إتمام التسجيل' : 'متابعة')}
          onPress={onNext}
          loading={loading}
          testID="memorization-next"
        />
      </View>
      <ModalSheet
        visible={showHint || help}
        title="كيف تحدّد محفوظك؟"
        onClose={() => {
          setHelp(false);
          onDismissHint();
        }}
        testID="memorization-hint"
      >
        <View className="gap-5">
          <Text
            className={`${typography.bodyLg} text-right text-fg-secondary dark:text-fg-secondary-dark`}
            style={arabicText}
          >
            اضغط على الحزب لتحديده كاملًا.
          </Text>
          <Text
            className={`${typography.bodyLg} text-right text-fg-secondary dark:text-fg-secondary-dark`}
            style={arabicText}
          >
            للحفظ الجزئي، أضف مقطعًا من الآيات.
          </Text>
          {program && (
            <Text
              className={`${typography.bodyMd} text-right text-fg-secondary dark:text-fg-secondary-dark`}
              style={arabicText}
            >
              المحفوظ القديم باللون الرمادي ولا يمكن تحديده مجددًا.
            </Text>
          )}
          <Button
            label="فهمت"
            onPress={() => {
              setHelp(false);
              onDismissHint();
            }}
            testID="dismiss-hint"
          />
        </View>
      </ModalSheet>
      <AyahRangePickerSheet
        visible={rangeOpen}
        surahs={surahs}
        onCancel={() => setRangeOpen(false)}
        validateRange={(range) =>
          old.some((r) => intersects(r, toInterval(range, surahs)))
            ? overlapMessage
            : null
        }
        onConfirm={(range) => {
          if (add(toInterval(range, surahs))) setRangeOpen(false);
        }}
      />
      {partial && (
        <ModalSheet
          visible
          title={`الحزب ${partial.hizb}`}
          onClose={() => setPartial(null)}
          testID="partial-hizb-sheet"
        >
          <View className="gap-3">
            {within(value, partial.bounds).map((range, index) => (
              <Text
                key={index}
                className={`${typography.bodyLg} text-right text-fg dark:text-fg-dark`}
                style={arabicText}
              >
                {formatInterval(range, surahs)}
              </Text>
            ))}
            <Pressable
              accessibilityRole="button"
              testID="clear-partial-hizb"
              onPress={() => {
                onChange(clearWithin(value, partial.bounds));
                setPartial(null);
              }}
              className="min-h-12 items-center justify-center"
            >
              <Text className={`${typography.labelLg} text-fg-error`}>
                إلغاء تحديد الحزب
              </Text>
            </Pressable>
          </View>
        </ModalSheet>
      )}
    </View>
  );
}
