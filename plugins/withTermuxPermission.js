const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
  withMainApplication,
  withProjectBuildGradle,
} = require('expo/config-plugins');

const RUN_COMMAND_PERM = 'com.termux.permission.RUN_COMMAND';
const TERMUX_PACKAGE = 'com.termux';
const NATIVE_PACKAGE_PATH = 'dev/hackdaytiu/codeserver/termux';
const PACKAGE_IMPORT = 'import dev.hackdaytiu.codeserver.termux.TermuxBridgePackage';
const RECEIVER_NAME = 'dev.hackdaytiu.codeserver.termux.TermuxResultReceiver';
const RECEIVER_ACTION = 'dev.hackdaytiu.codeserver.TERMUX_RESULT';
const KEEP_ALIVE_SERVICE_NAME = 'dev.hackdaytiu.codeserver.termux.TermuxKeepAliveService';
const JSCH_DEP = 'implementation("com.github.mwiede:jsch:2.28.9")';
const TERMUX_TARGET_SDK = 28;

/**
 * Expo Config Plugin for CodeServer (Embedded Headless Termux Wrapper):
 * 1. When package !== com.termux, adds RUN_COMMAND permission & <queries> for external Termux.
 *    When package === com.termux (embedded Termux replacement mode), skips self-permission/query.
 * 2. Registers TermuxResultReceiver for external bridge compatibility.
 * 3. Sets targetSdkVersion = 28 so Android allows direct execve() of Termux binaries inside
 *    /data/data/com.termux/files/usr/bin (same strategy as F-Droid Termux).
 * 4. Copies Kotlin modules (EmbeddedTermuxModule, TermuxPty, TermuxBridgeModule, DirectSshModule,
 *    GhTunnelModule, TermuxBridgePackage, TermuxResultReceiver) and CMake/JNI PTY source (termux.c).
 * 5. Configures externalNativeBuild (CMake) to compile libtermux.so, adds mwiede/jsch,
 *    enables expo.useLegacyPackaging=true (for libgh.so), and leaves bootstrap-aarch64.zip uncompressed.
 * 6. Registers TermuxBridgePackage in MainApplication.kt.
 */
module.exports = function withTermuxPermission(config) {
  const androidPackage = config.android?.package || 'com.termux';
  const isSelfTermux = androidPackage === TERMUX_PACKAGE;

  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
    for (const perm of [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.WAKE_LOCK',
    ]) {
      const hasP = manifest['uses-permission'].some(
        (entry) => entry.$ && entry.$['android:name'] === perm
      );
      if (!hasP) {
        manifest['uses-permission'].push({ $: { 'android:name': perm } });
      }
    }

    if (!isSelfTermux) {
      const hasPerm = manifest['uses-permission'].some(
        (entry) => entry.$ && entry.$['android:name'] === RUN_COMMAND_PERM
      );
      if (!hasPerm) {
        manifest['uses-permission'].push({
          $: { 'android:name': RUN_COMMAND_PERM },
        });
      }

      if (!manifest.queries) {
        manifest.queries = [];
      }
      const hasQuery = manifest.queries.some((q) =>
        (q.package || []).some((p) => p.$ && p.$['android:name'] === TERMUX_PACKAGE)
      );
      if (!hasQuery) {
        manifest.queries.push({
          package: [{ $: { 'android:name': TERMUX_PACKAGE } }],
        });
      }
    }

    const app = manifest.application && manifest.application[0];
    if (app) {
      if (!app.$) app.$ = {};
      app.$['android:extractNativeLibs'] = 'true';

      if (!app.receiver) {
        app.receiver = [];
      }
      const hasReceiver = app.receiver.some(
        (r) => r.$ && r.$['android:name'] === RECEIVER_NAME
      );
      if (!hasReceiver) {
        app.receiver.push({
          $: {
            'android:name': RECEIVER_NAME,
            'android:exported': 'true',
          },
          'intent-filter': [
            {
              action: [{ $: { 'android:name': RECEIVER_ACTION } }],
            },
          ],
        });
      }

      if (!app.service) {
        app.service = [];
      }
      const hasKeepAlive = app.service.some(
        (s) => s.$ && s.$['android:name'] === KEEP_ALIVE_SERVICE_NAME
      );
      if (!hasKeepAlive) {
        app.service.push({
          $: {
            'android:name': KEEP_ALIVE_SERVICE_NAME,
            'android:exported': 'false',
          },
        });
      }
    }

    return cfg;
  });

  config = withGradleProperties(config, (cfg) => {
    const key = 'expo.useLegacyPackaging';
    const existing = cfg.modResults.find((item) => item.type === 'property' && item.key === key);
    if (existing) {
      existing.value = 'true';
    } else {
      cfg.modResults.push({ type: 'property', key, value: 'true' });
    }
    return cfg;
  });

  config = withProjectBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (/targetSdkVersion\s*=\s*/.test(contents)) {
      contents = contents.replace(
        /targetSdkVersion\s*=\s*[^\n]+/,
        `targetSdkVersion = ${TERMUX_TARGET_SDK}`
      );
    } else if (/ext\s*\{/.test(contents)) {
      contents = contents.replace(
        /ext\s*\{/,
        `ext {\n        targetSdkVersion = ${TERMUX_TARGET_SDK}`
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;

    // Force targetSdkVersion = 28 inside defaultConfig so Termux binaries execute natively
    if (/targetSdkVersion\s+rootProject\.ext\.targetSdkVersion/.test(contents)) {
      contents = contents.replace(
        /targetSdkVersion\s+rootProject\.ext\.targetSdkVersion/,
        `targetSdkVersion ${TERMUX_TARGET_SDK}`
      );
    } else if (/targetSdkVersion\s+\d+/.test(contents)) {
      contents = contents.replace(
        /targetSdkVersion\s+\d+/,
        `targetSdkVersion ${TERMUX_TARGET_SDK}`
      );
    }

    // Keep React Native's autogenerated externalNativeBuild (libappmodules.so) completely untouched!
    // libtermux.so is compiled directly into jniLibs/arm64-v8a/libtermux.so in CI.
    if (!contents.includes('noCompress += ["zip"]')) {
      const extraBlock = `    androidResources {
        noCompress += ["zip"]
    }
    lint {
        disable "ExpiredTargetSdkVersion"
        checkReleaseBuilds false
        abortOnError false
    }`;
      if (contents.includes('android {')) {
        contents = contents.replace(
          /android\s*\{/,
          `android {\n${extraBlock}`
        );
      }
    }

    // Restrict ABI filter to arm64-v8a when libgh.so & bootstrap-aarch64.zip are bundled
    if (!contents.includes('abiFilters') && contents.includes('defaultConfig {')) {
      contents = contents.replace(
        /defaultConfig\s*\{/,
        `defaultConfig {\n        ndk {\n            abiFilters "arm64-v8a"\n        }`
      );
    }

    if (!contents.includes('com.github.mwiede:jsch')) {
      contents = contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    ${JSCH_DEP}`
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const srcDir = path.join(cfg.modRequest.projectRoot, 'plugins', 'termux-native');
      const destDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        NATIVE_PACKAGE_PATH
      );
      fs.mkdirSync(destDir, { recursive: true });
      for (const file of [
        'EmbeddedTermuxModule.kt',
        'TermuxKeepAliveService.kt',
        'TermuxPty.kt',
        'TermuxBridgeModule.kt',
        'DirectSshModule.kt',
        'GhTunnelModule.kt',
        'TermuxBridgePackage.kt',
        'TermuxResultReceiver.kt',
      ]) {
        fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
      }

      const jniSrcDir = path.join(srcDir, 'jni');
      const jniDestDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'jni'
      );
      fs.mkdirSync(jniDestDir, { recursive: true });
      for (const file of ['termux.c', 'CMakeLists.txt']) {
        fs.copyFileSync(path.join(jniSrcDir, file), path.join(jniDestDir, file));
      }

      return cfg;
    },
  ]);

  config = withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes(PACKAGE_IMPORT)) {
      contents = contents.replace(
        /^(package\s+[^\n]+\n)/m,
        `$1\n${PACKAGE_IMPORT}\n`
      );
    }
    if (!contents.includes('add(TermuxBridgePackage())')) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n              add(TermuxBridgePackage())`
      );
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
};
