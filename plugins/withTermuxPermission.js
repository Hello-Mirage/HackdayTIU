const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
  withMainApplication,
} = require('expo/config-plugins');

const RUN_COMMAND_PERM = 'com.termux.permission.RUN_COMMAND';
const TERMUX_PACKAGE = 'com.termux';
const NATIVE_PACKAGE_PATH = 'dev/hackdaytiu/codeserver/termux';
const PACKAGE_IMPORT = 'import dev.hackdaytiu.codeserver.termux.TermuxBridgePackage';
const RECEIVER_NAME = 'dev.hackdaytiu.codeserver.termux.TermuxResultReceiver';
const RECEIVER_ACTION = 'dev.hackdaytiu.codeserver.TERMUX_RESULT';
const JSCH_DEP = 'implementation("com.github.mwiede:jsch:2.28.9")';

/**
 * Expo Config Plugin for CodeServer:
 * 1. Injects com.termux.permission.RUN_COMMAND & <queries> for com.termux (optional fallback)
 * 2. Registers TermuxResultReceiver so headless Termux sends stdout/stderr back
 * 3. Copies Kotlin TermuxBridgeModule, DirectSshModule, GhTunnelModule, TermuxBridgePackage, TermuxResultReceiver
 * 4. Adds mwiede/jsch dependency and enables jniLibs.useLegacyPackaging = true so bundled libgh.so is executable
 * 5. Registers TermuxBridgePackage in MainApplication.kt
 */
module.exports = function withTermuxPermission(config) {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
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

    const app = manifest.application && manifest.application[0];
    if (app) {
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

  config = withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;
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
        'TermuxBridgeModule.kt',
        'DirectSshModule.kt',
        'GhTunnelModule.kt',
        'TermuxBridgePackage.kt',
        'TermuxResultReceiver.kt',
      ]) {
        fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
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
