const { withAppBuildGradle } = require('@expo/config-plugins');

// Expo's generated template ships a shared debug.keystore. Google Sign-In must
// use the developer's registered certificate instead. Release signing is
// handled separately by scripts/build-android-release.cjs.
const template = "storeFile file('debug.keystore')";
const replacement = "storeFile file(System.getProperty('user.home') + '/.android/debug.keystore')";

function withLocalDebugSigning(config) {
  return withAppBuildGradle(config, (config) => {
    if (config.modResults.language !== 'groovy') {
      throw new Error('Unexpected Android app Gradle format for debug signing.');
    }
    const contents = config.modResults.contents;
    if (contents.includes(replacement)) return config;
    if (!contents.includes(template)) {
      throw new Error('Could not locate Expo debug signing configuration.');
    }
    config.modResults.contents = contents.replace(template, replacement);
    return config;
  });
}

module.exports = withLocalDebugSigning;
