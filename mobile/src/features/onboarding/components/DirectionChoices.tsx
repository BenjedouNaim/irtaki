import { Pressable, Text, View } from 'react-native';
import type { UseQueryResult } from '@tanstack/react-query';
import type { previewMemorization } from '@/shared/api/onboarding.client';
import type { SurahDto } from '@/shared/api/quran.client';
import { arabicText } from '@/shared/theme/arabicText';
import { typography } from '@/shared/theme/typography';
import { rowStart } from '@/shared/theme/rtl';
import { Banner } from '@/shared/components/Banner';
import { SkeletonLoader } from '@/shared/components/SkeletonLoader';
import { StepTitle } from './OnboardingLayout';

type Direction = 'forward' | 'reverse';
export function DirectionChoices({
  direction,
  setDirection,
  preview,
  surahs,
}: {
  direction: Direction | null;
  setDirection: (value: Direction) => void;
  preview: UseQueryResult<Awaited<ReturnType<typeof previewMemorization>>>;
  surahs?: SurahDto[];
}) {
  return (
    <>
      <StepTitle
        title="اتجاه الحفظ"
        icon="book"
        subtitle="اختر الترتيب الذي تتّبعه في حفظ القرآن."
      />
      {preview.isPending ? (
        <SkeletonLoader variant="card" />
      ) : preview.isError || !preview.data ? (
        <Banner
          message="تعذر تحميل ورد الحفظ القادم"
          tone="error"
          onRetry={() => void preview.refetch()}
        />
      ) : (
        (['forward', 'reverse'] as const).map((value) => {
          const range = preview.data![value];
          const name = surahs?.find(
            (s) => s.number === range?.from.surah,
          )?.name_ar;
          const selected = direction === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setDirection(value)}
              testID={`direction-${value}`}
              className={`rounded-lg border p-4 gap-3 ${selected ? 'bg-primary-subtle dark:bg-primary-subtle-dark border-line-brand' : 'bg-surface dark:bg-surface-dark border-line dark:border-line-dark'}`}
            >
              <View
                className={`${rowStart} items-center justify-between gap-2`}
              >
                <Text
                  className={`${typography.headingMd} text-fg dark:text-fg-dark`}
                  style={arabicText}
                >
                  {value === 'forward'
                    ? 'من البقرة إلى الناس'
                    : 'من الناس إلى البقرة'}
                </Text>
                <View
                  className={`w-6 h-6 rounded-full border-2 items-center justify-center ${selected ? 'border-line-brand' : 'border-line-strong'}`}
                >
                  {selected && (
                    <View className="w-3 h-3 rounded-full bg-primary" />
                  )}
                </View>
              </View>
              <View className="h-px bg-line dark:bg-line-dark" />
              <Text
                className={`${typography.bodySm} text-fg-secondary dark:text-fg-secondary-dark`}
                style={arabicText}
              >
                ورد الحفظ القادم
              </Text>
              {range ? (
                <>
                  <Text
                    className={`${typography.headingLg} text-brand dark:text-brand-dark`}
                    style={arabicText}
                  >
                    سورة {name}
                  </Text>
                  <Text
                    className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
                    style={arabicText}
                  >
                    من الآية {range.from.ayah} إلى الآية {range.to.ayah}
                  </Text>
                </>
              ) : (
                <Text
                  className={`${typography.bodyMd} text-fg-secondary dark:text-fg-secondary-dark`}
                  style={arabicText}
                >
                  أتممت حفظ القرآن
                </Text>
              )}
            </Pressable>
          );
        })
      )}
    </>
  );
}
