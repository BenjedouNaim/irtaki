import React from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import { typography } from '@/shared/theme/typography';

const PRIVACY_URL = 'https://irtaki.chrigui.dev/privacy';

function openPage(url: string) {
  void Linking.openURL(url).catch(() =>
    Alert.alert('تعذر فتح الرابط', 'يرجى المحاولة مرة أخرى.'),
  );
}

/** Public privacy policy and the existing manual account-deletion request path. */
export function AccountPrivacyLinks({
  showDeletion = true,
}: {
  showDeletion?: boolean;
}) {
  return (
    <View className="items-center gap-1">
      <Pressable
        accessibilityRole="link"
        onPress={() => openPage(PRIVACY_URL)}
        className="min-h-12 justify-center"
        testID="privacy-policy-link"
      >
        <Text
          className={`${typography.bodySm} text-brand dark:text-brand-dark`}
        >
          سياسة الخصوصية
        </Text>
      </Pressable>
      {showDeletion && (
        <Pressable
          accessibilityRole="link"
          onPress={() => openPage(`${PRIVACY_URL}#delete-account`)}
          className="min-h-12 justify-center"
          testID="delete-account-link"
        >
          <Text className={`${typography.bodySm} text-fg-error`}>
            طلب حذف الحساب
          </Text>
        </Pressable>
      )}
    </View>
  );
}
