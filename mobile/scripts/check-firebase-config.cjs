// Exercise the real native config plugins without credentials or generated native projects.
const assert = require('node:assert/strict');
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname } = require('node:path');
const { spawnSync } = require('node:child_process');

const fixtureRoot = mkdtempSync(join(tmpdir(), 'irtaki-firebase-config-'));
try {
  const applicationId = 'com.example.irtaki.configtest';
  const androidConfig = join(fixtureRoot, 'google-services.json');
  const iosConfig = join(fixtureRoot, 'GoogleService-Info.plist');
  writeFileSync(androidConfig, JSON.stringify({
    project_info: { project_number: '123456789012', project_id: 'irtaki-config-test', storage_bucket: 'irtaki-config-test.appspot.com' },
    client: [{ client_info: { mobilesdk_app_id: '1:123456789012:android:1234567890abcdef', android_client_info: { package_name: applicationId } }, oauth_client: [{ client_id: '123456789012-test.apps.googleusercontent.com', client_type: 3 }], api_key: [{ current_key: 'config-test-placeholder' }] }],
    configuration_version: '1',
  }));
  writeFileSync(iosConfig, `<?xml version="1.0" encoding="UTF-8"?>
    <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
    <plist version="1.0"><dict>
    <key>GOOGLE_APP_ID</key><string>1:123456789012:ios:1234567890abcdef</string>
    <key>CLIENT_ID</key><string>123456789012-test.apps.googleusercontent.com</string>
    <key>REVERSED_CLIENT_ID</key><string>com.googleusercontent.apps.123456789012-test</string>
    <key>GCM_SENDER_ID</key><string>123456789012</string>
    <key>API_KEY</key><string>config-test-placeholder</string>
    <key>PROJECT_ID</key><string>irtaki-config-test</string>
    <key>BUNDLE_ID</key><string>${applicationId}</string>
    <key>PLIST_VERSION</key><string>1</string>
    </dict></plist>`);
  const otaCertificate = join(fixtureRoot, 'xprem-test-certificate.pem');
  const generatedCertificate = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=Irtaki test OTA', '-keyout', join(fixtureRoot, 'fixture-key.pem'), '-out', otaCertificate], { encoding: 'utf8' });
  assert.equal(generatedCertificate.status, 0, 'Could not generate a disposable OTA test certificate');
  const otaAppId = 'a14f9e06-5fc2-49df-a082-456b4ca6e814';
  const cli = join(dirname(require.resolve('expo/package.json')), 'bin/cli');
  const result = spawnSync(process.execPath, [cli, 'config', '--type', 'introspect', '--json'], {
    cwd: join(__dirname, '..'), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, EXPO_NO_DOTENV: '1', ANDROID_APPLICATION_ID: applicationId, IOS_BUNDLE_IDENTIFIER: applicationId,
      FIREBASE_ANDROID_CONFIG: androidConfig, FIREBASE_IOS_CONFIG: iosConfig, IOS_APNS_ENVIRONMENT: 'development',
      XPREM_APP_ID: otaAppId, XPREM_CERTIFICATE_PATH: otaCertificate },
  });
  if (result.status !== 0) {
    throw new Error(result.error?.message || result.stderr || result.stdout || 'Native Firebase config introspection failed; run expo config --type introspect for details.');
  }
  const config = JSON.parse(result.stdout);
  assert.equal(config.android.package, applicationId);
  assert.equal(config.ios.bundleIdentifier, applicationId);
  assert.equal(config.ios.entitlements['aps-environment'], 'development');
  assert.ok(config.plugins.includes('@react-native-firebase/app'));
  assert.ok(config.plugins.includes('@react-native-firebase/auth'));
  assert.ok(config.plugins.includes('@react-native-google-signin/google-signin'));
  // Both libraries declare this metadata. Different values fail Android's manifest merge.
  const firebaseConfig = require('../firebase.json')['react-native'];
  assert.equal(firebaseConfig.analytics_collection_deactivated, true);
  assert.equal(firebaseConfig.analytics_auto_collection_enabled, false);
  assert.equal(firebaseConfig.google_analytics_adid_collection_enabled, false);
  const manifest = config._internal.modResults.android.manifest;
  assert.equal(config.runtimeVersion, config.version);
  assert.equal(config.updates.url, 'https://ota.irtaki.chrigui.dev/manifest');
  assert.equal(config.updates.requestHeaders['expo-app-id'], otaAppId);
  const metadata = Object.fromEntries(manifest.manifest.application[0]['meta-data'].map(({ $ }) => [$['android:name'], $['android:value']]));
  assert.equal(metadata['expo.modules.updates.EXPO_UPDATE_URL'], config.updates.url);
  assert.equal(metadata['expo.modules.updates.ENABLED'], 'true');
  assert.ok(metadata['expo.modules.updates.CODE_SIGNING_CERTIFICATE'].includes('BEGIN CERTIFICATE'));
  assert.deepEqual(JSON.parse(metadata['expo.modules.updates.UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY']), config.updates.requestHeaders);

  assert.ok(manifest.manifest['uses-permission'].some((entry) =>
    entry.$['android:name'] === 'com.google.android.gms.permission.AD_ID' &&
    entry.$['tools:node'] === 'remove'), 'Android advertising ID permission must be removed');
  const defaultChannel = manifest.manifest.application[0]['meta-data'].find(
    (entry) => entry.$['android:name'] === 'com.google.firebase.messaging.default_notification_channel_id',
  );
  assert.ok(defaultChannel, 'Expo must declare the default notification channel');
  assert.equal(firebaseConfig.messaging_android_notification_channel_id, 'irtaki');
  assert.equal(defaultChannel.$['android:value'], firebaseConfig.messaging_android_notification_channel_id,
    'Expo and React Native Firebase must declare the same Android notification channel');
  const androidOnly = spawnSync(process.execPath, [cli, 'config', '--type', 'introspect', '--json'], {
    cwd: join(__dirname, '..'), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, EXPO_NO_DOTENV: '1', ANDROID_APPLICATION_ID: applicationId,
      FIREBASE_ANDROID_CONFIG: androidConfig, IOS_BUNDLE_IDENTIFIER: '', FIREBASE_IOS_CONFIG: '', XPREM_APP_ID: otaAppId, XPREM_CERTIFICATE_PATH: otaCertificate },
  });
  assert.equal(androidOnly.status, 0, androidOnly.stderr || 'Android-only introspection failed');
  const androidOnlyConfig = JSON.parse(androidOnly.stdout);
  assert.equal(androidOnlyConfig.android.package, applicationId);
  assert.ok(androidOnlyConfig.plugins.includes('@react-native-google-signin/google-signin'));
  assert.ok(!androidOnlyConfig.plugins.includes('@react-native-firebase/auth'));
  console.log('Android-only and combined Android/iOS Firebase, APNs and signed OTA configuration verified with temporary fixtures.');
} finally {
  rmSync(fixtureRoot, { recursive: true, force: true });
}
