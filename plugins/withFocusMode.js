const {
  IOSConfig,
  withAndroidManifest,
  withDangerousMod,
  withEntitlementsPlist,
  withMainApplication,
  withXcodeProject,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Expo Config Plugin for StudySync Focus Mode:
 * - Android: declares permissions (with maxSdkVersion caps on legacy storage),
 *   <queries>, disables allowBackup, declares FocusMonitorService (specialUse),
 *   copies Kotlin bridge sources, and registers FocusModePackage in MainApplication.
 * - iOS: adds com.apple.developer.family-controls entitlement, copies Swift/ObjC
 *   bridge sources into ios/<project>/FocusMode, and links them in Xcode target.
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
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.BLUETOOTH_CONNECT',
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

    // Cap deprecated external storage permissions cleanly to Android <= 12L (API 32)
    for (const entry of manifest['uses-permission']) {
      const name = entry.$?.['android:name'];
      if (
        name === 'android.permission.READ_EXTERNAL_STORAGE' ||
        name === 'android.permission.WRITE_EXTERNAL_STORAGE'
      ) {
        entry.$['android:maxSdkVersion'] = '32';
      }
    }

    manifest.queries = manifest.queries || [{}];
    const queriesNode = manifest.queries[0];
    queriesNode.intent = queriesNode.intent || [];

    const requiredIntents = [
      {
        action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
        data: [{ $: { 'android:scheme': 'tel' } }],
      },
      {
        action: [{ $: { 'android:name': 'android.intent.action.DIAL' } }],
      },
    ];

    for (const intentObj of requiredIntents) {
      const actionName = intentObj.action[0].$['android:name'];
      const scheme = intentObj.data?.[0]?.$?.['android:scheme'];
      const alreadyExists = queriesNode.intent.some(
        (existing) =>
          existing.action?.[0]?.$?.['android:name'] === actionName &&
          existing.data?.[0]?.$?.['android:scheme'] === scheme,
      );
      if (!alreadyExists) {
        queriesNode.intent.push(intentObj);
      }
    }

    const application = manifest.application?.[0];
    if (application) {
      application.$ = application.$ || {};
      application.$['android:allowBackup'] = 'false';
      application.service = application.service || [];
      const serviceName = 'com.studysync.focusmode.FocusMonitorService';
      const existingSvc = application.service.find(
        (svc) => svc.$?.['android:name'] === serviceName,
      );
      const serviceEntry = {
        $: {
          'android:name': serviceName,
          'android:exported': 'false',
          'android:foregroundServiceType': 'specialUse',
        },
        property: [
          {
            $: {
              'android:name': 'android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE',
              'android:value':
                'Blocks non-whitelisted distracting apps during active study focus sessions',
            },
          },
        ],
      };
      if (!existingSvc) {
        application.service.push(serviceEntry);
      } else {
        existingSvc.property = serviceEntry.property;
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
    }

    if (!contents.includes('FocusModePackage()')) {
      if (contents.includes('PackageList(this).packages.apply {')) {
        contents = contents.replace(
          'PackageList(this).packages.apply {',
          'PackageList(this).packages.apply {\n              add(FocusModePackage())',
        );
      } else if (contents.includes('val packages = PackageList(this).packages')) {
        contents = contents.replace(
          'val packages = PackageList(this).packages',
          'val packages = PackageList(this).packages\n            packages.add(FocusModePackage())',
        );
      }
    }

    mod.modResults.contents = contents;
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

  config = withDangerousMod(config, [
    'ios',
    (mod) => {
      const projectName =
        IOSConfig.XcodeUtils.getHackyProjectName(mod.modRequest.projectRoot, config);
      const srcDir = path.join(mod.modRequest.projectRoot, 'modules/focus-mode/ios');
      const destDir = path.join(
        mod.modRequest.platformProjectRoot,
        projectName,
        'FocusMode',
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

  config = withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    const projectName = IOSConfig.XcodeUtils.getProjectName(mod.modRequest.projectRoot);
    const target = IOSConfig.XcodeUtils.getApplicationNativeTarget({
      project,
      projectName,
    });
    const groupPath = `${projectName}/FocusMode`;

    IOSConfig.XcodeUtils.ensureGroupRecursively(project, groupPath);
    for (const filename of ['FocusModeModule.swift', 'FocusModeBridge.m']) {
      const filepath = path.join(groupPath, filename);
      if (!project.hasFile(filepath)) {
        IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
          filepath,
          groupName: groupPath,
          project,
          targetUuid: target.uuid,
        });
      }
    }
    return mod;
  });

  config = withEntitlementsPlist(config, (mod) => {
    mod.modResults['com.apple.developer.family-controls'] = true;
    return mod;
  });

  return config;
}

module.exports = withFocusMode;
