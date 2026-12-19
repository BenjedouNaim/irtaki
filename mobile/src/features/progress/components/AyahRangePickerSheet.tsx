import { arabicText } from '@/shared/theme/arabicText';
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '@/shared/components/Button';
import { ModalSheet } from '@/shared/components/ModalSheet';
import { Icon } from '@/shared/components/Icon';
import { typography } from '@/shared/theme/typography';
import { useThemeColors } from '@/shared/theme/colors';
import { rowStart } from '@/shared/theme/rtl';
import type { SurahDto } from '@/shared/api/quran.client';
import type { AyahPosition, AyahRange } from '../utils/ayahRange';

const EMPTY = 'اختر السورة والآية';

/** Hold to repeat, accelerating while pressed. Tap still changes exactly one. */
export function RepeatControl({
  delta,
  disabled,
  onStep,
}: {
  delta: 1 | -1;
  disabled: boolean;
  onStep: (delta: number) => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callback = useRef(onStep);
  callback.current = onStep;
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    if (disabled) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    }
  }, [disabled]);
  const repeat = () => {
    let delay = 220;
    const tick = () => {
      callback.current(delta);
      delay = Math.max(45, delay * 0.86);
      timer.current = setTimeout(tick, delay);
    };
    tick();
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={delta === 1 ? 'زيادة رقم الآية' : 'إنقاص رقم الآية'}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => callback.current(delta)}
      onLongPress={repeat}
      onPressOut={stop}
      className={`w-12 h-12 rounded-lg border border-line dark:border-line-dark items-center justify-center bg-canvas dark:bg-canvas-dark ${disabled ? 'opacity-40' : ''}`}
    >
      <Text
        className={`${typography.headingLg} text-brand dark:text-brand-dark`}
      >
        {delta === 1 ? '+' : '−'}
      </Text>
    </Pressable>
  );
}

/** Shared two-endpoint range picker. Never nests a second modal. */
export function AyahRangePickerSheet({
  visible,
  surahs,
  onCancel,
  onConfirm,
  validateRange,
}: {
  visible: boolean;
  surahs: readonly SurahDto[];
  onCancel: () => void;
  onConfirm: (range: AyahRange) => void;
  validateRange?: (range: AyahRange) => string | null;
}) {
  const colors = useThemeColors();
  const [from, setFrom] = useState<AyahPosition | null>(null);
  const [to, setTo] = useState<AyahPosition | null>(null);
  const [editing, setEditing] = useState<'from' | 'to' | null>(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [ayah, setAyah] = useState('');
  const selectedSurah = surahs.find((s) => s.number === selected);
  const ayahNumber = Number(ayah);
  const validAyah = Boolean(
    selectedSurah &&
    /^\d+$/.test(ayah) &&
    Number.isInteger(ayahNumber) &&
    ayahNumber >= 1 &&
    ayahNumber <= selectedSurah.ayah_count,
  );
  const ordinal = (point: AyahPosition) =>
    (surahs.find((s) => s.number === point.surah)?.ordinal_offset ?? 0) +
    point.ayah;
  const reversed = Boolean(from && to && ordinal(from) > ordinal(to));
  const rangeError =
    from && to && !reversed ? validateRange?.({ from, to }) : null;
  const normalizeSearch = (value: string) =>
    value
      .trim()
      .normalize('NFD')
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآ]/g, 'ا');
  // Reset on close, not on open. A native dismissal (back/swipe) while a surah
  // list is open leaves `editing` set; resetting only after reopening presented
  // the tall Android sheet and then immediately re-presented it compact, a
  // double navigation that crashes expo-router. Reopening must start compact.
  useEffect(() => {
    if (!visible) {
      setFrom(null);
      setTo(null);
      setEditing(null);
      setSearch('');
      setSelected(null);
      setAyah('');
    }
  }, [visible]);
  const openEndpoint = (which: 'from' | 'to') => {
    const value = which === 'from' ? from : to;
    setSelected(value?.surah ?? null);
    setAyah(value ? String(value.ayah) : '');
    setSearch('');
    setEditing(which);
  };
  const close = () => {
    if (editing) setEditing(null);
    else onCancel();
  };
  const confirmEndpoint = () => {
    if (!validAyah || !selected) return;
    const point = { surah: selected, ayah: ayahNumber };
    if (editing === 'from') setFrom(point);
    else setTo(point);
    setEditing(null);
  };
  const label = (point: AyahPosition | null) =>
    point
      ? `سورة ${surahs.find((s) => s.number === point.surah)?.name_ar ?? point.surah}، الآية ${point.ayah}`
      : EMPTY;
  const filtered = surahs.filter(
    (s) =>
      !search.trim() ||
      normalizeSearch(s.name_ar).includes(normalizeSearch(search)) ||
      String(s.number).startsWith(search.trim()),
  );
  const step = (delta: number) =>
    setAyah((value) =>
      String(
        Math.min(
          selectedSurah?.ayah_count ?? 1,
          Math.max(1, (Number(value) || 1) + delta),
        ),
      ),
    );
  return (
    <ModalSheet
      visible={visible}
      title={
        editing
          ? editing === 'from'
            ? 'بداية المقطع'
            : 'نهاية المقطع'
          : 'تحديد مقطع الآيات'
      }
      onClose={close}
      onDismiss={onCancel}
      tall={Boolean(editing)}
      testID="ayah-range-sheet"
    >
      {editing ? (
        <View className="flex-1 gap-3">
          <View
            className={`${rowStart} items-center gap-2 rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark px-3`}
          >
            <Icon name="search" tone="secondary" size={20} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="ابحث عن سورة"
              placeholderTextColor={colors.textTertiary}
              className={`${typography.bodyMd} flex-1 min-h-12 text-fg dark:text-fg-dark`}
              textAlign={arabicText.textAlign}
              accessibilityLabel="ابحث عن سورة"
            />
          </View>
          <FlatList
            data={filtered}
            keyExtractor={(s) => String(s.number)}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={{ flex: 1 }}
            contentContainerStyle={{ gap: 8, paddingBottom: 8 }}
            renderItem={({ item }) => {
              const active = selected === item.number;
              return (
                <View
                  className={`rounded-lg border ${active ? 'bg-primary-subtle dark:bg-primary-subtle-dark border-line-brand dark:border-line-brand-dark' : 'bg-surface dark:bg-surface-dark border-line dark:border-line-dark'}`}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`سورة ${item.name_ar}`}
                    onPress={() => {
                      if (!active) {
                        setSelected(item.number);
                        setAyah('1');
                      }
                    }}
                    className={`${rowStart} items-center gap-3 min-h-12 px-3 py-2`}
                  >
                    <View
                      className={`min-w-9 h-9 rounded-lg items-center justify-center ${active ? 'bg-primary dark:bg-primary-dark' : 'bg-subtle dark:bg-subtle-dark'}`}
                    >
                      <Text
                        className={`${typography.labelMd} ${active ? 'text-white' : 'text-fg dark:text-fg-dark'}`}
                      >
                        {item.number}
                      </Text>
                    </View>
                    <Text
                      className={`${typography.headingSm} flex-1 text-right ${active ? 'text-brand dark:text-brand-dark' : 'text-fg dark:text-fg-dark'}`}
                      style={arabicText}
                    >
                      {item.name_ar}
                    </Text>
                  </Pressable>
                  {active && (
                    <View
                      className={`${rowStart} items-center gap-2 bg-surface dark:bg-surface-dark rounded-lg m-2 p-2`}
                    >
                      <Text
                        className={`${typography.labelMd} flex-1 text-right text-fg-secondary dark:text-fg-secondary-dark`}
                        style={arabicText}
                      >
                        رقم الآية
                      </Text>
                      <View
                        style={{
                          direction: 'ltr',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <RepeatControl
                          delta={1}
                          disabled={ayahNumber >= item.ayah_count}
                          onStep={step}
                        />
                        <TextInput
                          testID="ayah-number"
                          accessibilityLabel="رقم الآية"
                          selectTextOnFocus
                          keyboardType="number-pad"
                          value={ayah}
                          onChangeText={(v) =>
                            setAyah(v.replace(/[^0-9]/g, ''))
                          }
                          onBlur={() => {
                            if (ayah && !validAyah)
                              setAyah(
                                String(
                                  Math.min(
                                    item.ayah_count,
                                    Math.max(1, Number(ayah) || 1),
                                  ),
                                ),
                              );
                          }}
                          style={{
                            width: 64,
                            textAlign: 'center',
                            textAlignVertical: 'center',
                            paddingVertical: 0,
                            writingDirection: 'ltr',
                          }}
                          className={`${typography.bodyLg} h-12 border border-line dark:border-line-dark rounded-lg text-fg dark:text-fg-dark`}
                        />
                        <RepeatControl
                          delta={-1}
                          disabled={ayahNumber <= 1}
                          onStep={step}
                        />
                      </View>
                    </View>
                  )}
                </View>
              );
            }}
          />
          {selectedSurah && !validAyah && (
            <Text
              className={`${typography.bodySm} text-right text-fg-error`}
              style={arabicText}
            >{`أدخل رقم آية من 1 إلى ${selectedSurah.ayah_count}`}</Text>
          )}
          <Button
            label="تأكيد"
            disabled={!validAyah}
            onPress={confirmEndpoint}
            testID="confirm-endpoint"
          />
        </View>
      ) : (
        <View className="gap-3">
          {(['from', 'to'] as const).map((which) => {
            const point = which === 'from' ? from : to;
            return (
              <Pressable
                key={which}
                accessibilityRole="button"
                accessibilityLabel={`${which === 'from' ? 'من' : 'إلى'}: ${label(point)}`}
                onPress={() => openEndpoint(which)}
                className={`${rowStart} min-h-[68px] items-center gap-4 border border-line dark:border-line-dark rounded-lg px-4 py-2`}
                testID={`range-${which}`}
              >
                <View className="flex-1">
                  <Text
                    className={`${typography.labelMd} text-right text-fg-secondary dark:text-fg-secondary-dark`}
                    style={arabicText}
                  >
                    {which === 'from' ? 'من' : 'إلى'}
                  </Text>
                  <Text
                    className={`${typography.bodyMdMedium} text-right ${point ? 'text-fg dark:text-fg-dark' : 'text-fg-tertiary dark:text-fg-tertiary-dark'}`}
                    style={arabicText}
                  >
                    {label(point)}
                  </Text>
                </View>
                <Icon name="chevron-left" tone="secondary" />
              </Pressable>
            );
          })}
          {reversed && (
            <Text
              className={`${typography.bodySm} text-right text-fg-error`}
              style={arabicText}
            >
              يجب أن تكون نهاية المقطع بعد بدايته أو مساوية لها.
            </Text>
          )}
          {rangeError && (
            <Text
              accessibilityRole="alert"
              className={`${typography.bodySm} text-right text-fg-error`}
              style={arabicText}
            >
              {rangeError}
            </Text>
          )}
          <Button
            label="إضافة المقطع"
            disabled={!from || !to || reversed || Boolean(rangeError)}
            onPress={() => {
              if (from && to && !reversed && !rangeError)
                onConfirm({ from, to });
            }}
            testID="add-ayah-range"
          />
        </View>
      )}
    </ModalSheet>
  );
}
