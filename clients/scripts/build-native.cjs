'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (result.error) { console.error(result.error.message); process.exit(1); }
  if (result.status !== 0) process.exit(result.status || 1);
}

const target = process.argv[2];
if (!['ios', 'android'].includes(target)) {
  console.error('Usage: node scripts/build-native.cjs ios|android');
  process.exit(1);
}
if (target === 'ios' && process.platform !== 'darwin') {
  console.error('iOS builds require macOS and Xcode.'); process.exit(1);
}
if (target === 'android') {
  const java = spawnSync('java', ['-version'], { encoding: 'utf8' });
  if (java.status !== 0) {
    console.error('Android build requires JDK 21 and Android SDK 37. Set JAVA_HOME and ANDROID_HOME; no global tools are installed by this script.');
    process.exit(1);
  }
}
run(process.execPath, [path.join(root, 'node_modules/@capacitor/cli/bin/capacitor'), 'sync', target], {
  env: { ...process.env, CI: 'true' }
});
if (target === 'ios') {
  // An unsigned device build checks native code without installing a simulator,
  // selecting a signing identity or needing an Apple Developer account.
  run('xcodebuild', [
    '-project', 'ios/App/App.xcodeproj', '-scheme', 'App',
    '-configuration', 'Debug', '-sdk', 'iphoneos',
    '-destination', 'generic/platform=iOS',
    '-derivedDataPath', path.join(root, 'build', 'ios'),
    '-clonedSourcePackagesDirPath', path.join(root, '.cache', 'swift-packages'),
    'CODE_SIGNING_ALLOWED=NO', 'build'
  ]);
} else {
  const windows = process.platform === 'win32';
  run(windows ? 'gradlew.bat' : './gradlew', ['assembleDebug', '--no-daemon'], {
    cwd: path.join(root, 'android'), shell: windows,
    env: { ...process.env, GRADLE_USER_HOME: path.join(root, '.cache', 'gradle') }
  });
}
