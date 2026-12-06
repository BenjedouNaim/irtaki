import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { TopBar } from '@/shared/components/TopBar';
import { Icon } from '@/shared/components/Icon';
import { Banner } from '@/shared/components/Banner';
import { SkeletonLoader } from '@/shared/components/SkeletonLoader';
import { listSurahs } from '@/shared/api/quran.client';
import { typography } from '@/shared/theme/typography';
import { arabicText } from '@/shared/theme/arabicText';
import { rowStart } from '@/shared/theme/rtl';
import { useStudentActivities } from './useStudentActivities';
import { RevisionDetails, RevisionHelp, surahName } from './ActivitySheets';
export function RevisionCycleScreen() {
  const { query } = useStudentActivities();
  const surahs = useQuery({
    queryKey: ['quran', 'surahs'],
    queryFn: listSurahs,
    staleTime: Infinity,
  });
  const [sheet, setSheet] = useState<number | 'help' | null>(null);
  const cycle = query.data?.cycle;
  const names = surahs.data ?? [];
  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <TopBar
        title="دورة المراجعة"
        trailing={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="كيف تُقسّم المراجعة؟"
            onPress={() => setSheet('help')}
            className="w-12 h-12 items-center justify-center"
          >
            <Icon name="circle-help" tone="brand" />
          </Pressable>
        }
      />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 24,
          gap: 18,
        }}
      >
        {query.isPending || surahs.isPending ? (
          <SkeletonLoader variant="card" />
        ) : query.isError || surahs.isError || !cycle ? (
          <Banner
            tone="error"
            message="تعذر تحميل دورة المراجعة"
            onRetry={() => {
              void query.refetch();
              void surahs.refetch();
            }}
          />
        ) : (
          <>
            <Text
              className={`${typography.headingMd} text-fg-secondary dark:text-fg-secondary-dark text-center`}
            >
              اليوم {cycle.day} من {cycle.length}
            </Text>
            <View
              className={`${rowStart} rounded-lg bg-surface dark:bg-surface-dark border border-line dark:border-line-dark py-4`}
            >
              {[
                [String(cycle.ahzabs), 'حزبًا'],
                [String(Math.round(cycle.pages)), 'صفحة'],
                [`≈ ${Math.round(cycle.pages / cycle.length)}`, 'صفحة يوميًا'],
              ].map(([value, label], i) => (
                <View
                  key={label}
                  className={`flex-1 items-center gap-1 ${i ? 'border-s border-line dark:border-line-dark' : ''}`}
                >
                  <Text
                    className={`${typography.headingXl} text-brand dark:text-brand-dark`}
                    style={{ writingDirection: 'ltr' }}
                  >
                    {value}
                  </Text>
                  <Text
                    className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark text-center`}
                  >
                    {label}
                  </Text>
                </View>
              ))}
            </View>
            <View className="rounded-lg bg-surface dark:bg-surface-dark border border-line dark:border-line-dark overflow-hidden">
              {cycle.portions.map((p, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`اليوم ${i + 1}`}
                  onPress={() => setSheet(i)}
                  className={`${rowStart} items-center gap-3 px-3 py-4 ${i ? 'border-t border-line dark:border-line-dark' : ''} ${cycle.day === i + 1 ? 'bg-primary-subtle dark:bg-primary-subtle-dark' : ''}`}
                >
                  <View className="w-[70px] gap-1">
                    <Text
                      className={`${typography.headingMd} text-fg dark:text-fg-dark`}
                      style={arabicText}
                    >
                      اليوم {i + 1}
                    </Text>
                    {cycle.day === i + 1 && (
                      <Text
                        className={`${typography.bodySm} text-brand dark:text-brand-dark`}
                        style={arabicText}
                      >
                        اليوم
                      </Text>
                    )}
                  </View>
                  <Text
                    className={`${typography.bodyMd} flex-1 text-fg-secondary dark:text-fg-secondary-dark`}
                    style={arabicText}
                  >
                    {p.ranges.length
                      ? `من سورة ${surahName(names, p.ranges[0].from.surah)}\nإلى سورة ${surahName(names, p.ranges.at(-1)!.to.surah)}`
                      : 'لا يوجد ورد مراجعة'}
                  </Text>
                  <Icon name="chevron-left" tone="brand" size={22} />
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
      {sheet === 'help' && <RevisionHelp onClose={() => setSheet(null)} />}
      {typeof sheet === 'number' && cycle?.portions[sheet] && (
        <RevisionDetails
          label={`اليوم ${sheet + 1}`}
          portion={cycle.portions[sheet]}
          surahs={names}
          onClose={() => setSheet(null)}
        />
      )}
    </View>
  );
}
