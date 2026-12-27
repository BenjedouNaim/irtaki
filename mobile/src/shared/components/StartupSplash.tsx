import React from 'react';
import { Image, Platform, View } from 'react-native';

export function StartupSplash() {
  if (Platform.OS !== 'android') return null;
  return (
    <View
      testID="startup-splash"
      className="flex-1 items-center justify-center bg-identity"
    >
      <Image
        source={require('../../../assets/images/splash.png')}
        style={{ width: 200, height: 200 }}
        resizeMode="contain"
        fadeDuration={0}
        accessible={false}
      />
    </View>
  );
}
