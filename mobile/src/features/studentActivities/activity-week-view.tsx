import React from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Icon } from '@/shared/components';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import { arabicText } from '@/shared/theme/arabicText';
import type { ActivityWeek } from '@/shared/api/activities.client';
import type { SurahDto } from '@/shared/api/quran.client';
import { segmentLabel, surahName } from './ActivitySheets';
import { ActivityWeekSummaryCard } from './activity-week-summary';
import { ActivityWeekPicker } from './activity-week-picker';
import {
  activityKinds,
  activityLabels,
  dayTitle,
} from './activity-history-copy';

export function ActivityWeekView({
  data,
  names,
  onWeekChange,
  onDay,
  testIDPrefix,
  children,
}: {
  data: ActivityWeek;
  names: SurahDto[];
  onWeekChange: (offset: number) => void;
  onDay: (date: string) => void;
  testIDPrefix: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <View className="mx-4 mb-3">
        <ActivityWeekPicker data={data} onWeekChange={onWeekChange} />
      </View>
      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: 24,
          gap: 12,
        }}
      >
        {(data.summary || data.attendance !== undefined) && (
          <ActivityWeekSummaryCard
            summary={data.summary}
            attendance={data.attendance}
          />
        )}
        {children}
        {data.days.map((day) => {
          const a = day.activity;
          const today = day.date === data.today;
          return (
            <Pressable
              key={day.date}
              accessibilityRole="button"
              accessibilityState={{ disabled: !a }}
              disabled={!a}
              testID={`${testIDPrefix}-${day.date}`}
              onPress={() => onDay(day.date)}
              className="rounded-lg overflow-hidden border border-line dark:border-line-dark bg-surface dark:bg-surface-dark"
            >
              <View
                className={`${rowStart} items-center justify-between p-3 ${today ? 'bg-primary-subtle dark:bg-primary-subtle-dark' : 'bg-subtle dark:bg-subtle-dark'}`}
              >
                <Text
                  className={`${typography.headingSm} text-fg dark:text-fg-dark`}
                  style={arabicText}
                >
                  {dayTitle(day.date)}
                  {today ? ' · اليوم' : ''}
                </Text>
                {a && <Icon name="chevron-left" tone="brand" size={20} />}
              </View>
              {!a ? (
                <Text
                  className={`${typography.bodySm} p-3 text-fg-secondary dark:text-fg-secondary-dark`}
                  style={arabicText}
                >
                  —
                </Text>
              ) : (
                activityKinds.map((kind) => {
                  const part = a[kind];
                  const ranges =
                    kind === 'memorization'
                      ? a.memorization
                        ? [a.memorization]
                        : []
                      : a[kind].ranges;
                  const r = ranges[0];
                  const details = !r
                    ? '—'
                    : r.from.surah === r.to.surah
                      ? `${surahName(names, r.from.surah)}، ${r.from.ayah} إلى ${r.to.ayah}`
                      : `من ${surahName(names, r.from.surah)} ${r.from.ayah} إلى ${surahName(names, r.to.surah)} ${r.to.ayah}`;
                  return (
                    <View
                      key={kind}
                      className={`${rowStart} items-center gap-2 p-3 border-t border-line dark:border-line-dark`}
                    >
                      <Text
                        className={`${typography.bodySm} w-20 text-fg-secondary dark:text-fg-secondary-dark`}
                        style={arabicText}
                      >
                        {activityLabels[kind]}
                      </Text>
                      <View className="flex-1">
                        <Text
                          className={`${typography.bodyMdMedium} text-fg dark:text-fg-dark`}
                          style={arabicText}
                        >
                          {details}
                        </Text>
                        {ranges.length > 1 && (
                          <Text
                            className={`${typography.labelSm} text-fg-secondary dark:text-fg-secondary-dark`}
                            style={arabicText}
                          >
                            {segmentLabel(ranges.length)}
                          </Text>
                        )}
                      </View>
                      <View className="w-6 h-6 items-center justify-center">
                        {ranges.length > 0 && (
                          <View
                            accessible
                            accessibilityLabel={
                              part?.completed ? 'مكتمل' : 'غير مكتمل'
                            }
                            className={`w-5 h-5 rounded-full items-center justify-center ${part?.completed ? 'bg-primary' : 'border-2 border-line-strong dark:border-line-dark'}`}
                          >
                            {part?.completed && (
                              <Icon name="check" tone="on-primary" size={14} />
                            )}
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </>
  );
}
