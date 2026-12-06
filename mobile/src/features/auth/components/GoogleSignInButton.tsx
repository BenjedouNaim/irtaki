import { ActivityIndicator, Pressable, Text } from 'react-native';
import { Image } from 'expo-image';
import { typography } from '@/shared/theme/typography';

export interface GoogleSignInButtonProps {
  loading: boolean;
  onPress: () => void;
}

/**
 * Localized sign-in button using Google's official multicolour G.
 * https://developers.google.com/identity/branding-guidelines
 */
export function GoogleSignInButton({
  loading,
  onPress,
}: GoogleSignInButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="تسجيل الدخول باستخدام Google"
      accessibilityState={{ disabled: loading, busy: loading }}
      disabled={loading}
      onPress={onPress}
      testID="google-sign-in-button"
      className="w-full flex-row items-center gap-2.5 rounded-2xl border bg-white px-3 py-3 active:opacity-80"
      style={{
        minHeight: 54,
        direction: 'ltr',
        borderColor: '#747775',
      }}
    >
      <Image
        source={require('../../../../assets/images/google-g.webp')}
        style={{ width: 20, height: 20 }}
        contentFit="contain"
        accessible={false}
      />
      <Text
        className={`flex-1 ${typography.labelLg} text-center`}
        style={{ color: '#1F1F1F', writingDirection: 'rtl' }}
      >
        تسجيل الدخول باستخدام Google
      </Text>
      {loading ? (
        <ActivityIndicator
          size="small"
          color="#1F1F1F"
          accessibilityLabel="جارٍ تسجيل الدخول"
        />
      ) : null}
    </Pressable>
  );
}
