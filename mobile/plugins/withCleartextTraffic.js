// Expo config plugin: lets Android release builds talk to a plain http:// API (e.g. a LAN or emulator
// backend at http://10.0.2.2:8000). Without it only debug builds can, and the app shows "Can't reach the server".
// Remove this plugin (or switch the API to https) before publishing to Google Play.
const { withAndroidManifest } = require('@expo/config-plugins');

module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) app.$['android:usesCleartextTraffic'] = 'true';
    return cfg;
  });
};
