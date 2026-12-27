import React, { useState } from 'react';
import {
  Linking,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { applicationId } from 'expo-application';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { Button } from '@/shared/components/Button';
import { typography } from '@/shared/theme/typography';

/** Not a route or dismissible modal: the app navigator is not mounted here. */
export function RequiredUpdateScreen() {
  const [error, setError] = useState(false);
  const [opening, setOpening] = useState(false);
  const { width, height } = useWindowDimensions();
  const illustrationWidth = Math.min(width - 48, 352, height * 0.45);
  const topSpacing = Math.min(68, height * 0.08);

  async function openStore() {
    setError(false);
    setOpening(true);
    try {
      if (!applicationId) throw new Error('Missing application ID');
      const id = encodeURIComponent(applicationId);
      try {
        await Linking.openURL(`market://details?id=${id}`);
      } catch {
        await Linking.openURL(
          `https://play.google.com/store/apps/details?id=${id}`,
        );
      }
    } catch {
      setError(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-canvas-dark">
      <StatusBar style="auto" />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 24,
          paddingTop: topSpacing,
          paddingBottom: 40,
        }}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Text
          className={`${typography.displayLg} text-center text-identity dark:text-identity-dark`}
          style={{ lineHeight: 72, writingDirection: 'rtl' }}
        >
          ارتقِ
        </Text>
        <Image
          source={require('../../../assets/images/required-update.webp')}
          contentFit="contain"
          style={{
            width: illustrationWidth,
            aspectRatio: 900 / 648,
            alignSelf: 'center',
            marginTop: 52,
            marginBottom: 24,
          }}
          accessible={false}
        />
        <View className="items-center gap-3">
          <Text
            accessibilityRole="header"
            className={`${typography.headingXl} text-center text-fg dark:text-fg-dark`}
          >
            تحديث التطبيق مطلوب
          </Text>
          <Text
            className={`${typography.bodyLg} text-center text-fg-secondary dark:text-fg-secondary-dark`}
          >
            للاستمرار في استخدام ارتقِ، يرجى تحديث التطبيق إلى أحدث إصدار من
            متجر Google Play.
          </Text>
        </View>
        <Button
          label="تحديث التطبيق"
          accessibilityLabel="تحديث التطبيق"
          loading={opening}
          className="mt-8"
          trailingIcon={
            <Image
              source={require('../../../assets/images/google-play.webp')}
              contentFit="contain"
              style={{ width: 22, height: 22 }}
              accessible={false}
            />
          }
          onPress={() => void openStore()}
        />
        {error && (
          <Text
            accessibilityRole="alert"
            className={`mt-3 ${typography.bodyMd} text-center text-fg-error dark:text-fg-warning-dark`}
          >
            تعذّر فتح المتجر. يرجى المحاولة مرة أخرى.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
