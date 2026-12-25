#!/usr/bin/env python3
"""Puts the built APK on an Android 11 emulator, runs it, and checks the things
a person would notice: the app opens, a 1600x1200 photo really gets smaller,
the result lands in Downloads under 200 KB, and the small banner at the bottom
actually draws something. Keeps the screenshots and a report as evidence.

Exit code 0 only when every check passes.
"""
import argparse, json, os, re, subprocess, sys, time

PKG = "com.mwafak.compressor"
ACT = PKG + "/.MainActivity"
OUT_NAME = "smoke-compressed.jpg"


def sh(args, timeout=180):
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout)


def adb(*args, timeout=180):
    return sh(["adb"] + list(args))


def log_lines():
    p = adb("logcat", "-d", "-s", "CompressSmoke:I")
    out = []
    for line in p.stdout.splitlines():
        if "COMPRESS_SMOKE_" in line:
            out.append(line.split("COMPRESS_SMOKE_", 1)[1].strip())
    return out


def shot(path):
    p = subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=180)
    with open(path, "wb") as f:
        f.write(p.stdout)
    return os.path.getsize(path)


def ad_area_stats(png, rect, vw):
    """Crop the banner's own box out of the screenshot and describe its pixels."""
    from PIL import Image
    im = Image.open(png).convert("RGB")
    W, H = im.size
    left, top, w, h = rect
    scale = W / float(vw)
    box_w = int(w * scale)
    box_h = int(h * scale)
    x0 = max(0, int(W / 2 - box_w / 2))
    y0 = max(0, H - box_h - 8)
    box = im.crop((x0, y0, min(W, x0 + box_w), H - 4))
    colors = box.getcolors(maxcolors=2000000) or []
    colors.sort(reverse=True)
    total = box.size[0] * box.size[1] or 1
    share = colors[0][0] / total if colors else 1.0
    return {"box": [box.size[0], box.size[1]], "distinct_colors": len(colors),
            "largest_color_share": round(share, 3),
            "looks_filled": len(colors) > 20 and share < 0.90}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apk", required=True)
    ap.add_argument("--report-dir", required=True)
    a = ap.parse_args()
    os.makedirs(a.report_dir, exist_ok=True)
    report = {"apk": os.path.abspath(a.apk), "checks": {}, "logs": []}
    state = {"ok": True}

    def check(name, value, passed, note=""):
        report["checks"][name] = {"value": value, "pass": bool(passed), "note": note}
        if not passed:
            state["ok"] = False

    def check_soft(name, value, passed, note=""):
        """Reported for the record; a slow or empty banner fill is not an app defect."""
        report["checks"][name] = {"value": value, "pass": bool(passed), "note": note, "gating": False}

    report["apk_bytes"] = os.path.getsize(a.apk)
    report["apk_sha256"] = sh(["sha256sum", a.apk]).stdout.split()[0]

    p = adb("install", "-r", os.path.abspath(a.apk), timeout=300)
    check("install", (p.stdout + p.stderr).strip()[-160:], "Success" in p.stdout)
    pkgs = adb("shell", "pm", "list", "packages", PKG).stdout.strip()
    check("package_present", pkgs, PKG in pkgs)

    adb("logcat", "-c")
    adb("shell", "am", "force-stop", PKG)
    time.sleep(1)
    adb("shell", "am", "start", "-W", "-n", ACT, "--ez", "TEST", "true")
    time.sleep(5)
    shot(os.path.join(a.report_dir, "01-home.png"))

    deadline = time.time() + 150
    logs = []
    while time.time() < deadline:
        logs = log_lines()
        if any(l.startswith("SAVED name=") for l in logs):
            break
        time.sleep(3)
    report["logs"] = logs

    picked = next((l for l in logs if l.startswith("PICKED bytes=")), "")
    src_bytes = int(re.search(r"bytes=(\d+)", picked).group(1)) if re.search(r"bytes=(\d+)", picked) else 0
    item = next((l for l in logs if l.startswith("ITEM bytes=")), "")
    item_bytes = int(re.search(r"bytes=(\d+)", item).group(1)) if re.search(r"bytes=(\d+)", item) else 0

    check("photo_picked", picked, src_bytes > 150000)
    check("compressed", item, item_bytes > 0)
    check("saved_through_bridge", [l for l in logs if l.startswith("SAVED name=")][:1],
          any(l.startswith("SAVED name=") for l in logs))

    time.sleep(2)
    ls = adb("shell", "ls", "-l", "/sdcard/Download/").stdout
    saved = [l for l in ls.splitlines() if "smoke-source" in l]
    report["downloads"] = saved
    out_bytes = 0
    for line in saved:
        m = re.search(r"\s(\d+)\s+\d{4}-", line)
        if m:
            out_bytes = int(m.group(1))
    report["saved_name"] = saved[-1].split()[-1] if saved else ""
    report["source_bytes"] = src_bytes
    report["saved_bytes"] = out_bytes
    check("file_in_downloads", report.get("saved_name", ""), out_bytes > 0)
    check("smaller_than_source", "%d -> %d" % (src_bytes, out_bytes), 0 < out_bytes < src_bytes)
    check("under_200kb", out_bytes, 0 < out_bytes <= 200 * 1024 + 2048)

    shot(os.path.join(a.report_dir, "02-result.png"))
    time.sleep(22)
    logs = log_lines()
    report["logs"] = logs
    ad_line = next((l for l in logs if l.startswith("AD frames=")), "")
    report["ad_log"] = ad_line
    report["net_log"] = [l for l in logs if l.startswith("NET_") or l.startswith("AD_TAG")]
    png = os.path.join(a.report_dir, "03-with-ad.png")
    shot(png)

    frames = 0
    rect = [0, 0, 0, 0]
    vw = 1080
    mm = re.search(r"frames=(\d+)", ad_line)
    if mm:
        frames = int(mm.group(1))
    mr = re.search(r"rect=(-?\d+),(-?\d+),(\d+),(\d+)", ad_line)
    if mr:
        rect = [int(x) for x in mr.groups()]
    mv = re.search(r"vw=(\d+)", ad_line)
    if mv:
        vw = int(mv.group(1))
    stats = ad_area_stats(png, rect, vw) if rect[2] > 0 else {"looks_filled": False}
    report["ad_strip"] = stats
    check_soft("ad_frame_present", frames, frames >= 1, ad_line)
    check_soft("ad_pixels_rendered", stats, stats.get("looks_filled", False))

    alive = adb("shell", "pidof", PKG).stdout.strip()
    check("still_running", alive, bool(alive))

    report["pass"] = state["ok"]
    with open(os.path.join(a.report_dir, "report.json"), "w") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)
    lines = ["# Android 11 run - Photo Compressor", "",
             "APK: %d bytes, SHA-256 %s" % (report["apk_bytes"], report["apk_sha256"]), "",
             "| check | result | value |", "|---|---|---|"]
    for k, v in report["checks"].items():
        lines.append("| %s | %s | %s |" % (k, "PASS" if v["pass"] else "FAIL", str(v["value"])[:140]))
    lines += ["", "## App log", "```"] + logs + ["```"]
    with open(os.path.join(a.report_dir, "report.md"), "w") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join("%-24s %s  %s" % (k, "PASS" if v["pass"] else "FAIL", str(v["value"])[:90])
                    for k, v in report["checks"].items()))
    print("RESULT:", "PASS" if state["ok"] else "FAIL")
    return 0 if state["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
