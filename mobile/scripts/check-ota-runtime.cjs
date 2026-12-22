const { execFileSync } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const nativeInputs = /^(mobile\/(?:app\.json|app\.config\.[^/]+|package(?:-lock)?\.json|firebase\.json|babel\.config\.[^/]+|metro\.config\.[^/]+|assets\/images\/(?:icon|adaptive-icon|splash)\.png|scripts\/(?:build-android-release\.cjs|android-release-signing\.gradle)|certs\/.*|(?:android|ios|plugins|modules)\/.*))$/;

function isVersionHigher(previous, next) {
  const parse = (v) => /^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null;
  const a = parse(previous);
  const b = parse(next);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return b[i] > a[i];
  }
  return false;
}

function assertRuntimeCompatibility({ previousPackage, previousConfig, nextConfig, changedPaths }) {
  // No installed build can receive OTA before the native integration exists.
  if (!previousPackage.dependencies?.['expo-updates']) return;
  const changes = changedPaths.filter((file) => nativeInputs.test(file));
  if (!changes.length) return;
  if (!isVersionHigher(previousConfig.version, nextConfig.version) ||
      !Number.isInteger(nextConfig.android?.versionCode) ||
      nextConfig.android.versionCode <= (previousConfig.android?.versionCode ?? 0)) {
    throw new Error(`Native build inputs changed (${changes.join(', ')}). Increase expo.version and expo.android.versionCode in mobile/app.json before publishing; release the new native runtime through Google Play.`);
  }
}

function main(base, head = 'HEAD') {
  if (!base || !/^[a-f\d]{40}$/i.test(base) || /^0+$/.test(base)) {
    throw new Error('A valid base commit SHA is required for the OTA native-runtime check.');
  }
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  const readJson = (ref, file) => JSON.parse(git('show', `${ref}:${file}`));
  assertRuntimeCompatibility({
    previousPackage: readJson(base, 'mobile/package.json'),
    previousConfig: readJson(base, 'mobile/app.json').expo,
    nextConfig: readJson(head, 'mobile/app.json').expo,
    changedPaths: git('diff', '--name-only', base, head, '--', 'mobile/').trim().split('\n'),
  });
  console.log('Android OTA runtime compatibility check passed.');
}

module.exports = { assertRuntimeCompatibility, isVersionHigher };
if (require.main === module) {
  try { main(process.argv[2], process.argv[3]); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
