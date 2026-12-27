import React from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { TopBar } from '@/shared/components/TopBar';
import { typography } from '@/shared/theme/typography';

/** Temporary student-facing screen while payment tracking is deferred. */
export function PaymentComingSoonScreen({
  back = false,
}: { back?: boolean } = {}) {
  const { width, height } = useWindowDimensions();
  const illustrationWidth = Math.min(width * 0.62, 280, height * 0.34);

  return (
    <View
      className="flex-1 bg-canvas dark:bg-canvas-dark"
      testID="payment-coming-soon"
    >
      <TopBar title="الدفع" back={back} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingTop: 24,
          paddingBottom: Math.min(height * 0.18, 144),
        }}
      >
        <Image
          source={require('../../../../assets/images/payment-coming-soon.webp')}
          contentFit="contain"
          accessible={false}
          style={{ width: illustrationWidth, aspectRatio: 640 / 634 }}
        />
        <View className="items-center gap-2 mt-8">
          <Text
            accessibilityRole="header"
            style={{ lineHeight: 64 }}
            className={`${typography.displayLg} text-center text-brand dark:text-brand-dark`}
          >
            الدفع قريبًا
          </Text>
          <Text
            className={`${typography.bodyLg} text-center text-fg-secondary dark:text-fg-secondary-dark`}
          >
            نعمل على إتاحة متابعة الاشتراكات في التطبيق.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
