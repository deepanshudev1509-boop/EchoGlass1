import fs from 'node:fs';
import path from 'node:path';

const androidDir = path.resolve(process.argv[2] || 'android');
const gradlePath = path.join(androidDir, 'app', 'build.gradle');
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');

function patchGradle(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`build.gradle not found at ${filePath}`);
  }
  let content = fs.readFileSync(filePath, 'utf8');
  const depsToEnsure = [
    { key: 'androidx.media:media:', line: '    implementation "androidx.media:media:1.7.0"' },
    { key: 'androidx.palette:palette:', line: '    implementation "androidx.palette:palette:1.0.0"' },
  ];

  const TARGET_VERSION_CODE = 6;
  const versionMatch = content.match(/versionCode\s+(\d+)/);
  if (versionMatch) {
    const currentCode = Number(versionMatch[1]);
    if (currentCode < TARGET_VERSION_CODE) {
      content = content.replace(/versionCode\s+\d+/, `versionCode ${TARGET_VERSION_CODE}`);
      console.log(`Bumped Android versionCode from ${currentCode} to ${TARGET_VERSION_CODE}.`);
    }
  }

  const missing = depsToEnsure.filter((d) => !content.includes(d.key));
  if (missing.length === 0) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log('Gradle dependencies already present.');
    return;
  }

  const depMatch = content.match(/dependencies\s*\{/);
  if (!depMatch || depMatch.index === undefined) {
    throw new Error('Could not find dependencies { block in app/build.gradle');
  }
  const insertAt = depMatch.index + depMatch[0].length;
  const block = '\n' + missing.map((d) => d.line).join('\n');
  content = content.slice(0, insertAt) + block + content.slice(insertAt);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`Added ${missing.length} media dependencies to app/build.gradle.`);
}

function patchManifest(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`AndroidManifest.xml not found at ${filePath}`);
  }
  let content = fs.readFileSync(filePath, 'utf8');

  const permissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.WAKE_LOCK',
    'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  ];

  const missingPerms = permissions.filter((perm) => !content.includes(`"${perm}"`));
  if (missingPerms.length > 0) {
    const lines = missingPerms
      .map((perm) => `    <uses-permission android:name="${perm}" />`)
      .join('\n');
    const manifestClose = content.indexOf('</manifest>');
    if (manifestClose === -1) {
      throw new Error('Invalid AndroidManifest.xml: missing </manifest>');
    }
    content = content.slice(0, manifestClose) + lines + '\n' + content.slice(manifestClose);
  }

  // Ensure cleartext traffic is allowed for redirected media streams on Android APK
  if (!content.includes('android:usesCleartextTraffic=')) {
    content = content.replace(
      /<application\b/i,
      '<application\n        android:usesCleartextTraffic="true"'
    );
  }

  // Ensure MainActivity stays singleTask so tapping the notification returns cleanly
  if (content.includes('.MainActivity') && !content.includes('android:launchMode="singleTask"')) {
    content = content.replace(
      /(<activity[^>]*android:name="[^"]*MainActivity"[^>]*)(android:launchMode="[^"]*")/i,
      '$1android:launchMode="singleTask"'
    );
    if (!content.includes('android:launchMode="singleTask"')) {
      content = content.replace(
        /(<activity[^>]*android:name="[^"]*MainActivity")/i,
        '$1\n            android:launchMode="singleTask"'
      );
    }
  }

  const additions = [];
  if (!content.includes('.MediaPlaybackService')) {
    additions.push(`
        <service
            android:name=".MediaPlaybackService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback"
            android:stopWithTask="false">
            <intent-filter>
                <action android:name="android.intent.action.MEDIA_BUTTON" />
            </intent-filter>
        </service>`);
  }

  if (!content.includes('androidx.media.session.MediaButtonReceiver')) {
    additions.push(`
        <receiver
            android:name="androidx.media.session.MediaButtonReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MEDIA_BUTTON" />
            </intent-filter>
        </receiver>`);
  }

  const iconPackIds = [
    'classic-blue', 'neon-gaming', 'golden-royal', 'pink-dream', 'purple-galaxy',
    'green-forest', 'red-fire', 'orange-sunset', 'cyan-ice', 'black-amoled',
    'white-minimal', 'rainbow-party', 'music-note', 'headphone', 'vinyl-disc',
    'cassette', 'guitar', 'mic', 'dj-disc', 'heart-music',
    'star-glow', 'crown-royal', 'diamond', 'flame',
  ];

  // Move LAUNCHER category off MainActivity (strictly inside </activity> so re-runs are idempotent)
  content = content.replace(
    /(<activity[^>]*android:name="[^"]*MainActivity"(?:(?!<\/activity>)[\s\S])*?)<category\s+android:name="android\.intent\.category\.LAUNCHER"\s*\/>/i,
    '$1'
  );

  const aliasAdditions = [];
  for (const id of iconPackIds) {
    const safe = id.replace(/-/g, '_');
    const aliasName = `.IconAlias_${safe}`;
    const enabledByDefault = id === 'classic-blue' ? 'true' : 'false';
    if (!content.includes(aliasName)) {
      aliasAdditions.push(`
        <activity-alias
            android:name="${aliasName}"
            android:enabled="${enabledByDefault}"
            android:exported="true"
            android:icon="@mipmap/ic_pack_${safe}"
            android:roundIcon="@mipmap/ic_pack_${safe}"
            android:label="@string/app_name"
            android:targetActivity=".MainActivity">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>`);
    }
  }

  const allAdditions = [...additions, ...aliasAdditions];
  if (allAdditions.length > 0) {
    const appClose = content.indexOf('</application>');
    if (appClose === -1) {
      throw new Error('Invalid AndroidManifest.xml: missing </application>');
    }
    content = content.slice(0, appClose) + allAdditions.join('\n') + '\n    ' + content.slice(appClose);
  }

  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Patched AndroidManifest.xml for background media playback and 25 icon packs.');
}

patchGradle(gradlePath);
patchManifest(manifestPath);
