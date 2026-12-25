#!/usr/bin/env python3
"""Puts the built APK on a real Android emulator, runs the app, compresses a
photo the way a person would, and keeps the evidence: screenshots, the log
lines from the app, and the saved file's size on the device.

Exit code 0 only when every check passes.
"""
import argparse, json, os, re, subprocess, sys, time

PKG = "com.mwafak.compressor"
ACT = PKG + "/.MainActivity"
EXTRA = PKG + ".TEST_IMAGE"
SRC_DIR = "/sdcard/Android/data/%s/files" % PKG
SRC_ON_DEVICE = SRC_DIR + "/smoke-source.jpg"
OUT_NAME = "smoke-compressed"


def sh(args, timeout=120, check=False):
    p = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
    if check and p.returncode != 0:
        raise RuntimeError("failed: %s\n%s\n%s" % (" ".join(args), p.stdout, p.stderr))
    return p


def adb(*args, timeout=120):
    return sh(["adb"] + list(args), timeout=timeout)


def make_photo(path, w=1600, h=1200):
    from PIL import Image, ImageDraw
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / (h - 1)
        d.line([(0, y), (w, y)], fill=(int(40 + 120 * t), int(90 + 100 * (1 - t)), int(180 - 60 * t)))
    for i in range(0, w, 40):
        d.line([(i, 0), (i - 300, h)], fill=(255, 255, 255), width=6)
    d.ellipse([w - 420, 80, w - 120, 380], fill=(255, 214, 102))
    d.rectangle([120, h - 480, 620, h - 140], fill=(20, 30, 60))
    img.save(path, "JPEG", quality=95)
    return path


def log_lines():
    p = adb("logcat", "-d", "-s", "CompressSmoke:I")
    return [l.split("CompressSmoke", 1)[-1].lstrip(": ").strip() for l in p.stdout.splitlines() if "COMPRESS_SMOKE_" in l]


def shot(path):
    p = subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=120)
    with open(path, "wb") as f:
        f.write(p.stdout)
    return os.path.getsize(path)


def ad_strip_stats(png):
    """The banner sits in the bottom bar. Report how much colour it has."""
    from PIL import Image
    im = Image.open(png).convert("RGB")
    w, h = im.size
    strip = im.crop((0, h - int(h * 0.075), w, h))
    colors = strip.getcolors(maxcolors=1000000) or []
    colors.sort(reverse=True)
    total = strip.size[0] * strip.size[1]
    top = colors[0][0] / total if colors else 1.0
    distinct = len(colors)
    return {"distinct_colors": distinct, "largest_color_share": round(top, 3),
            "looks_filled": distinct > 12 and top < 0.9}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apk", required=True)
    ap.add_argument("--report-dir", required=True)
    a = ap.parse_args()
    os.makedirs(a.report_dir, exist_ok=True)
    report = {"apk": os.path.abspath(a.apk), "checks": {}, "logs": []}
    ok = True

    def check(name, value, passed, note=""):
        nonlocal ok
        report["checks"][name] = {"value": value, "pass": bool(passed), "note": note}
        if not passed:
            ok = False

    apk_size = os.path.getsize(a.apk)
    report["apk_bytes"] = apk_size
    report["apk_sha256"] = sh(["sha256sum", a.apk]).stdout.split()[0]

    # 1. install
    p = adb("install", "-r", "-g", os.path.abspath(a.apk), timeout=300)
    check("install", (p.stdout + p.stderr).strip()[-200:], "Success" in p.stdout)
    report["installed_package"] = adb("shell", "pm", "list", "packages", PKG).stdout.strip()
    check("package_present", report["installed_package"], PKG in report["installed_package"])

    # 2. a photo on the device
    src = make_photo(os.path.join(a.report_dir, "source-photo.jpg"))
    # The app reads the photo from its own folder, so the test needs no storage
    # permission and the real flow (system picker) stays untouched.
    adb("shell", "mkdir", "-p", SRC_DIR)
    adb("push", src, SRC_ON_DEVICE)
    src_bytes = int(adb("shell", "stat", "-c", "%s", SRC_ON_DEVICE).stdout.strip() or 0)
    report["source_bytes"] = src_bytes
    check("source_on_device", src_bytes, src_bytes > 100000)

    # 3. launch through the real activity, in test mode
    adb("logcat", "-c")
    adb("shell", "am", "force-stop", PKG)
    time.sleep(1)
    adb("shell", "am", "start", "-W", "-n", ACT, "--es", EXTRA, SRC_ON_DEVICE)
    time.sleep(6)
    shot(os.path.join(a.report_dir, "01-home.png"))

    # 4. wait for the app to finish compressing and saving
    deadline = time.time() + 150
    logs = []
    while time.time() < deadline:
        logs = log_lines()
        if any("SAVED name=" in l for l in logs):
            break
        time.sleep(3)
    report["logs"] = logs
    check("compressed", [l for l in logs if l.startswith("ITEM bytes=")][:1],
          any(l.startswith("ITEM bytes=") for l in logs))
    check("saved_through_bridge", [l for l in logs if l.startswith("SAVED name=")][:1],
          any(l.startswith("SAVED name=") for l in logs))

    # 5. the file really landed in Downloads, and it is smaller
    time.sleep(2)
    ls = adb("shell", "ls", "-l", "/sdcard/Download/").stdout
    report["downloads"] = [l for l in ls.splitlines() if "smoke" in l]
    m = re.search(r"(\d+)\s+\S+\s+\S+\s+smoke-compressed", ls)
    out_bytes = int(m.group(1)) if m else 0
    if not out_bytes:
        stat = adb("shell", "stat", "-c", "%s %n", "/sdcard/Download/smoke-compressed.jpg").stdout.strip()
        try:
            out_bytes = int(stat.split()[0])
        except Exception:
            out_bytes = 0
    report["saved_bytes"] = out_bytes
    check("file_in_downloads", out_bytes, out_bytes > 0, "smoke-compressed.jpg")
    check("smaller_than_source", "%d -> %d" % (src_bytes, out_bytes), 0 < out_bytes < src_bytes)
    check("under_200kb", out_bytes, 0 < out_bytes <= 200 * 1024 + 2048)

    # 6. screenshots: the result screen, then the same screen after the banner
    shot(os.path.join(a.report_dir, "02-result.png"))
    time.sleep(9)
    logs = log_lines()
    report["logs"] = logs
    ad_line = [l for l in logs if l.startswith("AD frames=")]
    report["ad_log"] = ad_line
    shot(os.path.join(a.report_dir, "03-with-ad.png"))
    stats = ad_strip_stats(os.path.join(a.report_dir, "03-with-ad.png"))
    report["ad_strip"] = stats
    frames = 0
    if ad_line:
        mm = re.search(r"frames=(\d+)", ad_line[0])
        frames = int(mm.group(1)) if mm else 0
    check("ad_frame_present", frames, frames >= 1, "Adsterra iframe inside the bottom bar")
    check("ad_pixels_rendered", stats, stats["looks_filled"], "bottom bar is not a blank strip")

    # 7. the app is still alive (no crash)
    alive = adb("shell", "pidof", PKG).stdout.strip()
    check("still_running", alive, bool(alive))

    report["pass"] = ok
    with open(os.path.join(a.report_dir, "report.json"), "w") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)
    lines = ["# اختبار تطبيق ضغط الصور على أندرويد 11", ""]
    lines.append("APK: %d bytes, SHA-256 %s" % (apk_size, report["apk_sha256"]))
    lines.append("")
    lines.append("| الفحص | النتيجة | القيمة |")
    lines.append("|---|---|---|")
    for k, v in report["checks"].items():
        lines.append("| %s | %s | %s |" % (k, "نجح" if v["pass"] else "فشل", str(v["value"])[:120]))
    lines.append("")
    lines.append("## اللوج")
    lines.append("```")
    lines.extend(logs)
    lines.append("```")
    with open(os.path.join(a.report_dir, "report.md"), "w") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join("%-24s %s  %s" % (k, "PASS" if v["pass"] else "FAIL", str(v["value"])[:80])
                    for k, v in report["checks"].items()))
    print("RESULT:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
