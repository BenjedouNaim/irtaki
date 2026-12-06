const { withAppBuildGradle } = require('@expo/config-plugins');

// The SDK 54 generated release config uses a default file containing
// -dontoptimize. Use Android's optimized rules as well as enabling minification.
module.exports = function withOptimizedR8(config) {
  return withAppBuildGradle(config, (config) => {
    const template = 'getDefaultProguardFile("proguard-android.txt")';
    const optimized = 'getDefaultProguardFile("proguard-android-optimize.txt")';
    const contents = config.modResults.contents;
    if (contents.includes(optimized)) return config;
    if (!contents.includes(template)) {
      throw new Error('Could not locate the Android default ProGuard rules.');
    }
    config.modResults.contents = contents.replace(template, optimized);
    return config;
  });
};
