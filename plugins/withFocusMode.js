const {
  withAndroidManifest,
  withDangerousMod,
  withEntitlementsPlist,
  withMainApplication,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Expo Config Plugin for StudySync Focus Mode:
 * - Android: declares permissions & FocusMonitorService, copies Kotlin bridge
 *   sources into the prebuilt app, and registers FocusModePackage in MainApplication.
 * - iOS: adds com.apple.developer.family-controls entitlement and copies Swift/ObjC
 *   bridge sources into the prebuilt iOS project.
 */
function withFocusMode(config) {
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];

    const requiredPermissions = [
      'android.permission.PACKAGE_USAGE_STATS',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
    ];

    for (const permission of requiredPermissions) {
      const exists = manifest['uses-permission'].some(
        (entry) => entry.$?.['android:name'] === permission,
      );
      if (!exists) {
        manifest['uses-permission'].push({
          $: { 'android:name': permission },
        });
      }
    }

    const application = manifest.application?.[0];
    if (application) {
      application.service = application.service || [];
      const serviceName = 'com.studysync.focusmode.FocusMonitorService';
      const hasService = application.service.some(
        (svc) => svc.$?.['android:name'] === serviceName,
      );
      if (!hasService) {
        application.service.push({
          $: {
            'android:name': serviceName,
            'android:exported': 'false',
            'android:foregroundServiceType': 'specialUse',
          },
        });
      }
    }

    return mod;
  });

  config = withMainApplication(config, (mod) => {
    let contents = mod.modResults.contents;
    if (!contents.includes('com.studysync.focusmode.FocusModePackage')) {
      contents = contents.replace(
        'import com.facebook.react.PackageList',
        'import com.facebook.react.PackageList\nimport com.studysync.focusmode.FocusModePackage',
      );
      contents = contents.replace(
        'PackageList(this).packages.apply {',
        'PackageList(this).packages.apply {\n              add(FocusModePackage())',
      );
      mod.modResults.contents = contents;
    }
    return mod;
  });

  config = withDangerousMod(config, [
    'android',
    (mod) => {
      const srcDir = path.join(
        mod.modRequest.projectRoot,
        'modules/focus-mode/android/src/main/java/com/studysync/focusmode',
      );
      const destDir = path.join(
        mod.modRequest.platformProjectRoot,
        'app/src/main/java/com/studysync/focusmode',
      );
      if (fs.existsSync(srcDir)) {
        fs.mkdirSync(destDir, { recursive: true });
        for (const file of fs.readdirSync(srcDir)) {
          fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
        }
      }
      return mod;
    },
  ]);

  config = withEntitlementsPlist(config, (mod) => {
    mod.modResults['com.apple.developer.family-controls'] = true;
    return mod;
  });

  return config;
}

module.exports = withFocusMode;
