const assert = require('node:assert/strict');
const test = require('node:test');
const { assertRuntimeCompatibility, isVersionHigher } = require('./check-ota-runtime.cjs');
const previousConfig = { version: '1.0.0', android: { versionCode: 2 } };
const previousPackage = { dependencies: { 'expo-updates': '~29.0.20' } };
const check = (changedPaths, nextConfig = previousConfig, pkg = previousPackage) =>
  assertRuntimeCompatibility({ previousPackage: pkg, previousConfig, nextConfig, changedPaths });

test('JS-only updates keep the installed native runtime', () => {
  assert.doesNotThrow(() => check(['mobile/src/app/index.tsx', 'mobile/assets/images/required-update.webp']));
});
test('new native dependencies cannot publish under an existing version', () => {
  for (const file of ['mobile/package-lock.json', 'mobile/app.config.js', 'mobile/firebase.json', 'mobile/plugins/test.js', 'mobile/modules/example.js', 'mobile/certs/xprem.pem', 'mobile/assets/images/adaptive-icon.png']) {
    assert.throws(() => check([file]), /Increase expo.version/);
  }
});
test('requires both store version and build code to increase', () => {
  assert.throws(() => check(['mobile/app.json'], { version: '1.1.0', android: { versionCode: 2 } }));
  assert.throws(() => check(['mobile/app.json'], { version: '1.0.0', android: { versionCode: 3 } }));
  assert.doesNotThrow(() => check(['mobile/app.json', 'mobile/package-lock.json'], { version: '1.1.0', android: { versionCode: 3 } }));
});
test('first OTA-enabled build has no previous OTA clients', () => {
  assert.doesNotThrow(() => check(['mobile/package-lock.json'], previousConfig, { dependencies: {} }));
});
test('version comparison uses numeric components', () => {
  assert.equal(isVersionHigher('1.9.0', '1.10.0'), true);
  assert.equal(isVersionHigher('1.10.0', '1.9.0'), false);
  assert.equal(isVersionHigher('1.0.0', '1.0.0'), false);
});
