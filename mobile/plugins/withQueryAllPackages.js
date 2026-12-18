// Expo config plugin: adds <uses-permission android:name="android.permission.QUERY_ALL_PACKAGES"/>
// so the scanner can see every installed app on Android 11+. Android only; nothing is added for iOS.
const { withAndroidManifest } = require('@expo/config-plugins');

module.exports = function withQueryAllPackages(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const name = 'android.permission.QUERY_ALL_PACKAGES';
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    if (!manifest['uses-permission'].some((p) => p.$ && p.$['android:name'] === name)) {
      manifest['uses-permission'].push({ $: { 'android:name': name } });
    }
    return cfg;
  });
};
