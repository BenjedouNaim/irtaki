const { existsSync } = require('node:fs');
const { resolve, relative } = require('node:path');

/** Firebase files and application identifiers belong to the app's Firebase registrations. */
module.exports = ({ config }) => {
  const androidId = process.env.ANDROID_APPLICATION_ID;
  const iosId = process.env.IOS_BUNDLE_IDENTIFIER;
  const androidFile = process.env.FIREBASE_ANDROID_CONFIG;
  const iosFile = process.env.FIREBASE_IOS_CONFIG;
  const firebaseConfigured = Boolean(androidFile || iosFile);
  const otaAppId = process.env.XPREM_APP_ID;
  const otaCertificate = process.env.XPREM_CERTIFICATE_PATH;
  if (Boolean(otaAppId) !== Boolean(otaCertificate)) {
    throw new Error(
      'Set both XPREM_APP_ID and XPREM_CERTIFICATE_PATH to enable signed OTA.',
    );
  }
  if (otaCertificate && !existsSync(resolve(__dirname, otaCertificate))) {
    throw new Error(
      'XPREM_CERTIFICATE_PATH must point to the public xprem signing certificate.',
    );
  }
  return {
    ...config,
    // Keep the runtime tied to the store version. CI requires a version bump
    // for changes to native build inputs, so incompatible bundles cannot match.
    runtimeVersion: config.version,
    updates: otaAppId
      ? {
          enabled: true,
          url: 'https://ota.irtaki.chrigui.dev/manifest',
          codeSigningCertificate: relative(
            __dirname,
            resolve(__dirname, otaCertificate),
          ),
          codeSigningMetadata: { keyid: 'main', alg: 'rsa-v1_5-sha256' },
          requestHeaders: {
            'expo-app-id': otaAppId,
            'expo-channel-name': 'production',
            'xprem-branch': '',
          },
          checkAutomatically: 'ON_ERROR_RECOVERY',
          fallbackToCacheTimeout: 0,
        }
      : { enabled: false },
    android: {
      ...config.android,
      ...(androidId ? { package: androidId } : {}),
      ...(androidFile ? { googleServicesFile: androidFile } : {}),
    },
    ios: {
      ...config.ios,
      ...(iosId ? { bundleIdentifier: iosId } : {}),
      ...(iosFile ? { googleServicesFile: iosFile } : {}),
      ...(iosFile
        ? {
            entitlements: {
              ...config.ios?.entitlements,
              'aps-environment':
                process.env.IOS_APNS_ENVIRONMENT || 'development',
            },
          }
        : {}),
    },
    plugins: [
      ...(config.plugins || []).filter(
        (plugin) =>
          (Array.isArray(plugin) ? plugin[0] : plugin) !==
          'expo-build-properties',
      ),
      'expo-updates',
      ['expo-notifications', { defaultChannel: 'irtaki' }],
      ...(firebaseConfigured
        ? ['@react-native-firebase/app', '@react-native-google-signin/google-signin']
        : []),
      // The Auth config plugin only applies iOS URL-scheme mods. Android-only
      // builds use native autolinking and do not require an iOS Firebase file.
      ...(iosFile ? ['@react-native-firebase/auth'] : []),
      ...(androidFile ? ['./plugins/with-local-debug-signing.cjs'] : []),
      [
        'expo-build-properties',
        {
          android: {
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
            // Expo Modules Core reads @Field through reflection. Preserve it
            // until our SDK includes the upstream fix (expo/expo#51206).
            extraProguardRules:
              '-keep @interface expo.modules.kotlin.records.Field { *; }',
          },
          ios: { useFrameworks: 'static' },
        },
      ],
      './plugins/with-optimized-r8.cjs',
    ],
  };
};
