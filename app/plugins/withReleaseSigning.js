/**
 * Android release signing for the Play Store upload key, applied on every `expo prebuild`.
 *
 * If app/credentials/android-signing.properties exists, release builds are signed with the keystore
 * it names; otherwise they fall back to the debug key (fine for testing, not accepted by Google Play).
 *
 *   storeFile=upload-keystore.jks      (relative to app/credentials/)
 *   storePassword=…
 *   keyAlias=upload
 *   keyPassword=…
 *
 * app/credentials/ is gitignored. Keep a backup of the keystore: without it you can't update the app
 * (unless Play App Signing resets the upload key).
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// faith-invaders: release signing';

function apply(src) {
  if (src.includes(MARK)) return src;
  const header = `${MARK}
def faithSigningFile = rootProject.file('../credentials/android-signing.properties')
def faithSigning = new Properties()
if (faithSigningFile.exists()) { faithSigningFile.withInputStream { faithSigning.load(it) } }

`;
  let out = src.replace(/^android \{/m, `${header}android {`);

  // a release signing config next to the debug one
  out = out.replace(
    /signingConfigs \{\n/,
    `signingConfigs {
        release {
            if (faithSigningFile.exists()) {
                storeFile rootProject.file('../credentials/' + faithSigning['storeFile'])
                storePassword faithSigning['storePassword']
                keyAlias faithSigning['keyAlias']
                keyPassword faithSigning['keyPassword']
            }
        }
`,
  );

  // the release build type uses it when the credentials are there
  const rel = out.search(/buildTypes \{[\s\S]*?release \{/);
  if (rel < 0) throw new Error('withReleaseSigning: no release build type found in app/build.gradle');
  const at = out.indexOf('signingConfig signingConfigs.debug', out.indexOf('release {', rel));
  if (at < 0) throw new Error('withReleaseSigning: release build type has no signingConfig line');
  out =
    out.slice(0, at) +
    'signingConfig faithSigningFile.exists() ? signingConfigs.release : signingConfigs.debug' +
    out.slice(at + 'signingConfig signingConfigs.debug'.length);
  return out;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') throw new Error('withReleaseSigning: expected a Groovy build.gradle');
    cfg.modResults.contents = apply(cfg.modResults.contents);
    return cfg;
  });
};
