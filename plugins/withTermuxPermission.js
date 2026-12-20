const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const RUN_COMMAND_PERM = 'com.termux.permission.RUN_COMMAND';
const TERMUX_PACKAGE = 'com.termux';
const NATIVE_PACKAGE_PATH = 'dev/hackdaytiu/codeserver/termux';
const PACKAGE_IMPORT = 'import dev.hackdaytiu.codeserver.termux.TermuxBridgePackage';

/**
 * Expo Config Plugin for CodeServer:
 * 1. Injects com.termux.permission.RUN_COMMAND & <queries> for com.termux
 * 2. Copies real Kotlin TermuxBridgeModule (uses startService on RunCommandService)
 * 3. Registers TermuxBridgePackage in MainApplication.kt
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
      for (const file of ['TermuxBridgeModule.kt', 'TermuxBridgePackage.kt']) {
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
