#!/usr/bin/env bash
# Bygger FreeMyTV-projektor.apk (Free My TV för kompisens HY300 Pro+) utan Gradle:
# aapt2 -> javac -> d8 -> zipalign -> apksigner, som simbasjungles/free-my-tv build.sh (MIT).
# Behöver en JDK (17+) och Android SDK (build-tools 34+, en plattform android-34+). Körs av .github/workflows/android.yml.
#   KEYSTORE=nyckel.keystore KS_PASS=… bash android/build.sh   → FreeMyTV-projektor.apk i repots rot
#   PROFILE=kontor bash android/build.sh                          → FreeMyTV-kontor.apk: Yuris TV på jobbet (Xiaomi-stickan),
#     egen app (io.freemytv.kontor) som läser android/kontor.js i stället för kompis.js. Samma kod i övrigt.
#   PROFILE=padda bash android/build.sh                           → FreeMyTV-padda.apk: Paddan (Abilia-plattan hemma, Android 10),
#     egen app (io.freemytv.padda) som läser tv/ (Hemma, samma som The Frame) och android/padda.js. Hemskärm på plattan.
#   PROFILE=iptv bash android/build.sh                            → FreeMyIPTV.apk: IPTV-appen (iptv/, som på The Frame) för
#     Xiaomi-stickan, egen app (io.freemytv.iptv), inte startskärm. Kontor öppnar den med IPTV-länken (kontor/iptv.js).
# Utan KEYSTORE skapas en tillfällig nyckel (en sådan APK kan inte uppdatera en installerad, signerad med den riktiga).
set -euo pipefail
cd "$(dirname "$0")/.."

PROFILE="${PROFILE:-kompis}"
case "$PROFILE" in
  kompis) PKG=io.freemytv.projektor; LABEL="Free My TV"; APK=FreeMyTV-projektor.apk ;;
  kontor) PKG=io.freemytv.kontor; LABEL="Free My TV Kontor"; APK=FreeMyTV-kontor.apk ;;
  iptv) PKG=io.freemytv.iptv; LABEL="IPTV"; APK=FreeMyIPTV.apk ;;
  padda) PKG=io.freemytv.padda; LABEL="My TV Paddan"; APK=FreeMyTV-padda.apk ;;
  *) echo "Okänd PROFILE: $PROFILE"; exit 1 ;;
esac
VERSION_NAME="$(grep -o "VERSION = '[^']*'" android/index.html | cut -d"'" -f2)"
VERSION_CODE="${VERSION_CODE:-1}"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[ -n "$SDK" ] && [ -d "$SDK/build-tools" ] || { echo "Android SDK saknas (ANDROID_HOME)."; exit 1; }
# Beprövade versioner före de senaste (build-tools 34/35, plattform 34/35): äldre projektorer läser deras APK:er säkert.
pick() { for v in "$@"; do [ -e "$v" ] && { echo "$v"; return; }; done; }
BT="$(pick "$SDK/build-tools/34.0.0" "$SDK/build-tools/35.0.0" "$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)")"
AJ="$(pick "$SDK/platforms/android-34/android.jar" "$SDK/platforms/android-35/android.jar" "$(ls -d "$SDK"/platforms/android-*/android.jar | sort -V | tail -1)")"
echo "build-tools: $BT"
echo "plattform:   $AJ"
echo "version:     $VERSION_NAME ($VERSION_CODE)"
echo "profil:      $PROFILE ($PKG)"

OUT=android/out
rm -rf "$OUT"
mkdir -p "$OUT/assets" "$OUT/classes" "$OUT/gen"

python3 android/assets.py "$OUT/assets" "$PROFILE"
# Paddan: väckordsmodellerna ("Hej ORTI", reserven "Okay Nabu") till HejOrti.java (android/wakeword/README.md).
if [ "$PROFILE" = padda ]; then mkdir -p "$OUT/assets/wakeword"; cp android/wakeword/*.tflite android/wakeword/*.json "$OUT/assets/wakeword/"; fi
# Appens namn för profilen; paketnamnet byts av aapt2 (klasserna ligger kvar i io.freemytv.projektor).
sed "s|android:label=\"Free My TV\"|android:label=\"$LABEL\"|" android/AndroidManifest.xml > "$OUT/AndroidManifest.xml"
# IPTV-appen är ingen startskärm: utan HOME-filtret (raderna mellan markeringarna i AndroidManifest.xml).
# Inte heller Hem-tjänsten (HomeKeyService), som bara hör till hemskärmen.
if [ "$PROFILE" = iptv ]; then sed -i '/<!-- HOME-BÖRJAR -->/,/<!-- HOME-SLUTAR -->/d; /<!-- HEMTJANST-BÖRJAR -->/,/<!-- HEMTJANST-SLUTAR -->/d' "$OUT/AndroidManifest.xml"; fi
# Spotify-delen (mediasessionen och ljudmätaren, MediaBridge.java) bara i Kontor-appen: inga extra behörigheter i de andra.
if [ "$PROFILE" != kontor ]; then sed -i '/<!-- MEDIA-BEHORIGHET-BÖRJAR -->/,/<!-- MEDIA-BEHORIGHET-SLUTAR -->/d; /<!-- MEDIA-TJANST-BÖRJAR -->/,/<!-- MEDIA-TJANST-SLUTAR -->/d' "$OUT/AndroidManifest.xml"; fi
# Paddan: mikrofonen för "Hej ORTI" (HejOrti.java).
if [ "$PROFILE" = padda ]; then sed -i 's|<uses-permission android:name="android.permission.INTERNET" />|&\n    <uses-permission android:name="android.permission.RECORD_AUDIO" />|' "$OUT/AndroidManifest.xml"; grep -q RECORD_AUDIO "$OUT/AndroidManifest.xml"; fi
# Paddan: frontkameran för rörelsevakten (Rorelse.java; inga bilder sparas). Inget krav på kamera för att installera.
if [ "$PROFILE" = padda ]; then sed -i 's|<uses-permission android:name="android.permission.INTERNET" />|&\n    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.camera.front" android:required="false" />|' "$OUT/AndroidManifest.xml"; grep -q 'permission.CAMERA' "$OUT/AndroidManifest.xml"; fi

# Ikonerna: alla appar har O.R.T.I.:s emblem (android/res, docs/identitet.md; Yuri 2026-12-09).
cp -R android/res "$OUT/res"
"$BT/aapt2" compile --dir "$OUT/res" -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$AJ" --manifest "$OUT/AndroidManifest.xml" -A "$OUT/assets" \
  --rename-manifest-package "$PKG" \
  --java "$OUT/gen" --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" "$OUT/res.zip"

javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -bootclasspath "$AJ" -classpath "$AJ" \
  -d "$OUT/classes" $(find android/src "$OUT/gen" -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$AJ" --output "$OUT" $(find "$OUT/classes" -name '*.class')
(cd "$OUT" && zip -qj base.apk classes.dex)

# Paddan: väckordsmotorn (android/jni/microwakeword, microWakeWord från Home Assistants app) byggs med NDK:n för
# plattans processor (32- och 64-bitars ARM). De andra apparna har inget bibliotek (WakeWord.available() = false).
if [ "$PROFILE" = padda ]; then
  NDK="${ANDROID_NDK_HOME:-${ANDROID_NDK_LATEST_HOME:-${ANDROID_NDK_ROOT:-}}}"
  [ -n "$NDK" ] && [ -d "$NDK" ] || { echo "Android NDK saknas (ANDROID_NDK_HOME)."; exit 1; }
  echo "ndk:         $NDK"
  for ABI in armeabi-v7a arm64-v8a; do
    cmake -S android/jni/microwakeword -B "$OUT/ndk-$ABI" -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" \
      -DANDROID_ABI="$ABI" -DANDROID_PLATFORM=android-24 -DANDROID_STL=c++_static -DCMAKE_BUILD_TYPE=Release \
      -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON >/dev/null
    cmake --build "$OUT/ndk-$ABI" --target microwakeword -j"$(nproc)" >/dev/null
    mkdir -p "$OUT/lib/$ABI"
    "$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip" -o "$OUT/lib/$ABI/libmicrowakeword.so" "$OUT/ndk-$ABI/libmicrowakeword.so"
  done
  (cd "$OUT" && zip -qr base.apk lib)
  ls -la "$OUT"/lib/*/
fi
"$BT/zipalign" -f -p 4 "$OUT/base.apk" "$OUT/aligned.apk"

if [ -z "${KEYSTORE:-}" ]; then
  KEYSTORE="$OUT/tillfallig.keystore"; KS_PASS=freemytv; export KS_PASS
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KS_PASS" -keypass "$KS_PASS" -alias fmtv \
    -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=Free My TV Projektor (tillfällig)" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KS_PASS --key-pass env:KS_PASS \
  --out "$APK" "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose "$APK" | head -6
"$BT/aapt2" dump badging "$APK" | head -3
ls -la "$APK"
