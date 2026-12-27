import React from 'react';
import { Text, View } from 'react-native';
import type { ActivityWeekSummary } from '@/shared/api/activities.client';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { typography } from '@/shared/theme/typography';
import { estimatedPageLabel } from './activity-pages';

const activities = [
  { key: 'memorization', title: 'الحفظ والتكرار' },
  { key: 'recent', title: 'مراجعة الجديد' },
  { key: 'rotating', title: 'مراجعة البقية' },
] as const;

export function ActivityWeekSummaryCard({
  summary,
  attendance,
}: {
  summary?: ActivityWeekSummary;
  attendance?: boolean | null;
}) {
  return (
    <View
      className="gap-3 rounded-lg border border-line dark:border-line-dark bg-surface dark:bg-surface-dark p-3"
      testID="activity-week-summary"
    >
      {summary && (
        <View className={rowStart}>
          {activities.map(({ key, title }, index) => {
            const count = summary.counts[key];
            const pages =
              key === 'memorization'
                ? summary.memorized_pages
                : summary.reviewed_pages?.[key];
            return (
              <React.Fragment key={key}>
                {index > 0 && (
                  <View className="w-px bg-line dark:bg-line-dark" />
                )}
                <View className="flex-1 items-center gap-1 px-1">
                  <Text
                    className={`${typography.headingSm} text-center text-brand dark:text-brand-dark`}
                    style={{
                      writingDirection: 'rtl',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {count.expected
                      ? `${count.completed} من ${count.expected}`
                      : '—'}
                  </Text>
                  <Text
                    className={`${typography.bodySm} text-center text-fg dark:text-fg-dark`}
                  >
                    {title}
                  </Text>
                  {pages !== undefined && count.expected > 0 && (
                    <Text
                      className={`${typography.bodySm} text-center text-fg-secondary dark:text-fg-secondary-dark`}
                    >
                      {estimatedPageLabel(pages)}
                    </Text>
                  )}
                </View>
              </React.Fragment>
            );
          })}
        </View>
      )}
      {attendance !== undefined && (
        <>
          {summary && <View className="h-px bg-line dark:bg-line-dark" />}
          <View className={`${rowStart} items-center justify-between gap-2`}>
            <Text
              className={`${typography.headingSm} text-fg dark:text-fg-dark`}
              style={arabicText}
            >
              حضور التسميع
            </Text>
            <Text
              className={`${typography.bodySm} ${attendance === true ? 'text-brand dark:text-brand-dark' : 'text-fg-secondary dark:text-fg-secondary-dark'}`}
              style={arabicText}
            >
              {attendance === null
                ? 'لم يُسجّل الحضور'
                : attendance
                  ? 'حاضر'
                  : 'غائب'}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}
