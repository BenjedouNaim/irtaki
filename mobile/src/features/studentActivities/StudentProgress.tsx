import React from 'react';
import { Text, View } from 'react-native';
import { Banner } from '@/shared/components/Banner';
import { SkeletonLoader } from '@/shared/components/SkeletonLoader';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import { lightColors, useThemeColors } from '@/shared/theme/colors';
import { arabicText } from '@/shared/theme/arabicText';
import { useStudentActivities } from './useStudentActivities';
export function StudentProgress() {
  const { query } = useStudentActivities(),
    colors = useThemeColors();
  if (query.isPending) return <SkeletonLoader variant="card" />;
  if (query.isError || !query.data)
    return (
      <Banner
        tone="error"
        message="تعذر تحميل بيانات التقدّم"
        onRetry={() => void query.refetch()}
      />
    );
  const { progress: p } = query.data;
  const oldColor = lightColors.borderWarning,
    programColor = colors.bgPrimary;
  const programEquiv = p.grid.reduce((sum, h) => sum + h.program, 0);
  const oldEquiv = p.grid.reduce((sum, h) => sum + h.old, 0);
  const rows = Array.from({ length: 10 }, (_, i) =>
    p.grid.slice(i * 6, i * 6 + 6),
  );
  return (
    <View className="gap-4">
      <View className="rounded-lg bg-surface dark:bg-surface-dark border border-line dark:border-line-dark p-4 gap-3">
        <Text
          className={`${typography.headingMd} text-fg dark:text-fg-dark`}
          style={arabicText}
        >
          الأحزاب المكتملة
        </Text>
        <Text
          className={`${typography.displayLg} text-brand dark:text-brand-dark text-right`}
          style={{ writingDirection: 'ltr' }}
        >
          {p.totalComplete} / 60
        </Text>
        <View
          className={`${rowStart} h-3 w-full bg-muted dark:bg-muted-dark rounded-full overflow-hidden`}
        >
          <View
            style={{
              width: `${(programEquiv / 60) * 100}%`,
              backgroundColor: programColor,
            }}
          />
          <View
            style={{
              width: `${(oldEquiv / 60) * 100}%`,
              backgroundColor: oldColor,
            }}
          />
        </View>
        <View className={`${rowStart} gap-2 justify-between`}>
          {[
            ['محفوظ البرنامج', p.programComplete, programColor],
            ['المحفوظ القديم', p.oldComplete, oldColor],
          ].map(([label, count, color]) => (
            <View
              key={String(label)}
              className={`${rowStart} items-center gap-1 flex-1`}
            >
              <View
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: String(color) }}
              />
              <Text
                className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark flex-1`}
                style={arabicText}
              >
                {label} · {count}
              </Text>
            </View>
          ))}
        </View>
      </View>
      <View className="gap-1.5" testID="student-progress-grid">
        {rows.map((row, i) => (
          <View key={i} className={`${rowStart} gap-1.5`}>
            {row.map((h) => {
              const old = h.old === 1,
                program = h.program === 1;
              const partial = !old && !program && h.old + h.program > 0;
              return (
                <View
                  key={h.number}
                  accessible
                  accessibilityLabel={`الحزب ${h.number}، المحفوظ القديم ${Math.round(h.old * 100)}%، محفوظ البرنامج ${Math.round(h.program * 100)}%`}
                  className="flex-1 h-[43px] rounded-md border overflow-hidden items-center justify-center"
                  style={{
                    backgroundColor: program
                      ? programColor
                      : old
                        ? oldColor
                        : partial
                          ? colors.bgPrimarySubtle
                          : colors.bgSurface,
                    borderColor: program
                      ? programColor
                      : old
                        ? oldColor
                        : colors.borderDefault,
                  }}
                >
                  <Text
                    className={typography.headingMd}
                    style={{
                      color: program
                        ? colors.textOnPrimary
                        : old
                          ? lightColors.textPrimary
                          : colors.textPrimary,
                    }}
                  >
                    {h.number}
                  </Text>
                  {partial && (
                    <View
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        height: 5,
                        left: 0,
                        right: 0,
                        backgroundColor: colors.bgMuted,
                      }}
                    >
                      {h.spans.map((span, k) => (
                        <View
                          key={k}
                          style={{
                            position: 'absolute',
                            start: `${span.start * 100}%`,
                            width: `${(span.end - span.start) * 100}%`,
                            height: 5,
                            backgroundColor:
                              span.kind === 'old' ? oldColor : programColor,
                          }}
                        />
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}
