#!/usr/bin/env bash
set -euo pipefail

RES_DIR="android/app/src/main/res"

if [ ! -d "$RES_DIR" ]; then
  echo "Android res directory not found at $RES_DIR"
  exit 1
fi

echo "Applying EchoGlass Android launcher icons and dark splash screen..."

# Legacy and round launcher icons across all densities
for density in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  mkdir -p "$RES_DIR/mipmap-${density}"
  rm -f "$RES_DIR/mipmap-${density}/ic_launcher_foreground.png"
  cp -f "public/android-icons/mipmap-${density}/ic_launcher.png" "$RES_DIR/mipmap-${density}/ic_launcher.png"
  cp -f "public/android-icons/mipmap-${density}/ic_launcher_round.png" "$RES_DIR/mipmap-${density}/ic_launcher_round.png"
done

# Adaptive icon layers (drawable-nodpi prevents blur/double-scaling)
mkdir -p "$RES_DIR/drawable-nodpi"
cp -f "public/android-icons/ic_launcher_foreground.png" "$RES_DIR/drawable-nodpi/ic_launcher_foreground.png"
cp -f "public/android-icons/ic_launcher_background.png" "$RES_DIR/drawable-nodpi/ic_launcher_background.png"

# Remove any default Capacitor vector icon layers that would collide with drawable-nodpi PNGs
rm -f "$RES_DIR/drawable/ic_launcher_background.xml"
rm -f "$RES_DIR/drawable-v24/ic_launcher_foreground.xml"

# Adaptive icon XML descriptors
mkdir -p "$RES_DIR/mipmap-anydpi-v26"
cp -f "public/android-icons/mipmap-anydpi-v26/ic_launcher.xml" "$RES_DIR/mipmap-anydpi-v26/ic_launcher.xml"
cp -f "public/android-icons/mipmap-anydpi-v26/ic_launcher_round.xml" "$RES_DIR/mipmap-anydpi-v26/ic_launcher_round.xml"

# Dark background color value
mkdir -p "$RES_DIR/values"
cp -f "public/android-icons/values/ic_launcher_background.xml" "$RES_DIR/values/ic_launcher_background.xml"

# Portrait & landscape dark radial-glow splash screens
mkdir -p "$RES_DIR/drawable"
cp -f "public/android-icons/drawable/splash.png" "$RES_DIR/drawable/splash.png"

for dir in "$RES_DIR"/drawable-port-*; do
  [ -d "$dir" ] && cp -f "public/android-icons/drawable/splash.png" "$dir/splash.png"
done

for dir in "$RES_DIR"/drawable-land-*; do
  [ -d "$dir" ] && cp -f "public/android-icons/drawable/splash_land.png" "$dir/splash.png"
done

# Ensure the splash theme uses a dark background matching EchoGlass
if [ -f "$RES_DIR/values/styles.xml" ]; then
  if ! grep -q "android:windowBackground" "$RES_DIR/values/styles.xml"; then
    sed -i 's|<item name="android:background">@drawable/splash</item>|<item name="android:background">@drawable/splash</item>\n        <item name="android:windowBackground">@drawable/splash</item>\n        <item name="android:statusBarColor">#060b16</item>\n        <item name="android:navigationBarColor">#060b16</item>|' "$RES_DIR/values/styles.xml"
  fi
fi

echo "EchoGlass Android icon and splash assets applied successfully."

# Apply native Android background playback, MediaSession, and notification controls
echo "Applying EchoGlass native background playback classes and manifest patches..."
JAVA_DEST="android/app/src/main/java/com/echoglass/app"
mkdir -p "$JAVA_DEST"
cp -f android-native/java/com/echoglass/app/*.java "$JAVA_DEST/"

mkdir -p "$RES_DIR/layout"
cp -f android-native/res/layout/bridge_layout_main.xml "$RES_DIR/layout/bridge_layout_main.xml"

mkdir -p "$RES_DIR/drawable"
cp -f android-native/res/drawable/ic_notif_*.xml "$RES_DIR/drawable/"

node scripts/patch-android-native.mjs android
echo "EchoGlass native background playback setup complete."

# Copy all 24 preset App Icon Pack drawables into mipmap-xxxhdpi for dynamic launcher icon switching
echo "Copying EchoGlass 25 Icon Pack assets..."
mkdir -p "$RES_DIR/mipmap-xxxhdpi"
for icon in public/app-icons/*.png; do
  base="$(basename "$icon" .png)"
  if [ "$base" = "my-photo" ]; then
    continue
  fi
  safe_name="ic_pack_${base//-/_}.png"
  cp -f "$icon" "$RES_DIR/mipmap-xxxhdpi/$safe_name"
done
echo "App Icon Pack assets copied."


