// Lets non-production Android builds talk to the backend over plain http://.
//
// Release builds on Android 9+ block http:// by default, but the Say Ra backend
// runs on a LAN machine (http://<LAN-IP>:3000), so a preview APK installed on a
// phone could not reach it. This turns cleartext traffic on for every build except
// the EAS "production" profile, which should use an https:// backend.
const { withAndroidManifest } = require('expo/config-plugins');

function setCleartextTraffic(androidManifest, enabled) {
  const application = androidManifest.manifest.application?.[0];
  if (!application) return androidManifest;
  if (enabled) {
    application.$['android:usesCleartextTraffic'] = 'true';
  } else {
    delete application.$['android:usesCleartextTraffic'];
  }
  return androidManifest;
}

function withCleartextTraffic(config) {
  // EAS sets EAS_BUILD_PROFILE on the build server; it is unset for local prebuilds.
  const enabled = process.env.EAS_BUILD_PROFILE !== 'production';
  return withAndroidManifest(config, (cfg) => {
    cfg.modResults = setCleartextTraffic(cfg.modResults, enabled);
    return cfg;
  });
}

module.exports = withCleartextTraffic;
module.exports.setCleartextTraffic = setCleartextTraffic;
