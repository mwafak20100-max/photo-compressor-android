#!/usr/bin/env bash
# Builds ضغط الصور: the page and its scripts go into assets, and a WebView
# serves them from 127.0.0.1. Works on GitHub Actions (SDK already installed)
# or on any machine with build-tools + a platform.
set -euo pipefail

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/workspace/appbuild/sdk}}"
BT="$(ls -d "$SDK"/build-tools/*/ 2>/dev/null | sort -V | tail -1)"
PLAT="$(ls -d "$SDK"/platforms/android-*/ 2>/dev/null | sort -V | tail -1)"
if [ -z "$BT" ] || [ -z "$PLAT" ]; then
  echo "no Android build-tools or platform under $SDK" >&2
  exit 1
fi
BT="${BT%/}"; PLAT="${PLAT%/}"
JAR="$PLAT/android.jar"
echo "build-tools: $BT"
echo "platform:    $PLAT"

OUT=build
rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

"$BT/aapt2" compile --dir res -o "$OUT/res.zip"
"$BT/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$JAR" \
  --manifest AndroidManifest.xml \
  -A assets \
  --java "$OUT/gen" \
  --min-sdk-version 21 \
  --target-sdk-version 34 \
  --version-code "${VERSION_CODE:-1}" --version-name "${VERSION_NAME:-1.0.0}" \
  "$OUT/res.zip"

SRCS=$(find src "$OUT/gen" -name '*.java')
if command -v javac >/dev/null 2>&1; then
  javac -encoding UTF-8 -source 8 -target 8 -nowarn -bootclasspath "$JAR" -classpath "$JAR" \
    -d "$OUT/classes" $SRCS
else
  # no JDK on this machine: the Eclipse compiler does the same job on a JRE
  ECJ="${ECJ_JAR:-/workspace/appbuild/ecj.jar}"
  java -jar "$ECJ" -8 -nowarn -encoding UTF-8 -bootclasspath "$JAR" -classpath "$JAR" \
    -d "$OUT/classes" $SRCS
fi

"$BT/d8" --lib "$JAR" --min-api 21 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')

( cd "$OUT/dex" && zip -q -X ../base.apk classes.dex )

"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"

if [ -n "${KEYSTORE:-}" ] && [ -f "${KEYSTORE}" ]; then
  "$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "pass:${KS_PASS}" \
    --key-pass "pass:${KS_PASS}" --out dist/compress-images.apk "$OUT/aligned.apk"
else
  mkdir -p dist
  cp "$OUT/aligned.apk" dist/compress-images.apk
  echo "WARNING: no keystore, APK is unsigned"
fi

"$BT/apksigner" verify --print-certs dist/compress-images.apk | head -5 || true
ls -l dist/compress-images.apk
echo "OK"
