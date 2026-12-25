# ضغط الصور — Photo Compressor (Android)

A small, offline Android app: pick photos, choose a target size (100 KB, 200 KB,
500 KB, 1 MB, or best quality) and a maximum width, and the app shrinks them on
the device itself. Nothing is uploaded anywhere, there is no account and no
watermark, and the compressed files land in the phone's Downloads folder.

- **Package:** `com.mwafak.compressor`
- **Size:** about 100 KB
- **Needs:** Android 5.0 and newer
- **Ads:** one small 320×50 banner pinned at the bottom. It never covers the
  tool and it is the only ad in the app.

## How it works

`MainActivity` starts a tiny HTTP server on `127.0.0.1` and serves the page in
`assets/` from it, so the UI runs as a normal page inside the WebView. The
compression is done by `assets/app.js` on a canvas: it re-encodes the photo as
JPEG and walks the quality down until the result fits the size the person asked
for, shrinking the dimensions as well when quality alone is not enough.

## Build

```sh
./build.sh          # uses $ANDROID_HOME, or the SDK under /workspace/appbuild/sdk
```

The build needs only `build-tools` and a platform, no Gradle. Sign it with
`KEYSTORE=... KS_PASS=... ./build.sh`.

## Test

`.github/workflows/android-build-and-test.yml` builds the source, then installs
`dist/compress-images.apk` on an Android 11 emulator, launches it with a photo,
compresses it through the real UI, saves it, and checks that the file is in
Downloads and smaller than the original and that the banner rendered. The
screenshots and `report.md` are committed to `docs/test/android11/`.
