/* ضغط الصور: كل الشغل بيحصل هنا على الجهاز. الصورة بتترسم على canvas،
   وبنلف على جودة الـ JPEG لحد ما توصل للحجم المطلوب. مفيش أي رفع لأي سيرفر. */
(function () {
  "use strict";

  var $ = function (sel) { return document.querySelector(sel); };
  var listEl = $("#list");
  var actionsEl = $("#actions");
  var goBtn = $("#go");
  var saveBtn = $("#save");
  var pickBtn = $("#pick");
  var fileInput = $("#file");

  var targetBytes = 200 * 1024;
  var maxDim = 1600;
  var items = [];
  var seq = 0;
  var busy = false;
  var smokeMode = false;

  function fmt(bytes) {
    if (bytes < 1024) return bytes + " بايت";
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " ك.ب";
    return (bytes / 1024 / 1024).toFixed(1) + " م.ب";
  }

  function log(msg) { console.log("COMPRESS_SMOKE_" + msg); }

  /* ---------- الاختيار ---------- */

  pickBtn.addEventListener("click", function () { fileInput.click(); });
  fileInput.addEventListener("change", function () {
    var files = Array.prototype.slice.call(fileInput.files || []);
    fileInput.value = "";
    if (files.length) addFiles(files);
  });

  function addFiles(files) {
    files.forEach(function (file) {
      if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return;
      var item = {
        id: ++seq,
        file: file,
        name: file.name || ("صورة-" + seq + ".jpg"),
        before: file.size,
        after: 0,
        blob: null,
        url: URL.createObjectURL(file),
        state: "new"
      };
      items.push(item);
      renderRow(item);
    });
    updateActions();
  }

  function renderRow(item) {
    var row = document.createElement("div");
    row.className = "row";
    row.id = "row-" + item.id;
    row.innerHTML =
      '<img class="thumb" alt="">' +
      '<div class="meta">' +
        '<div class="name"></div>' +
        '<div class="sizes"><span class="before"></span><span class="sep"> ← </span><span class="after">—</span></div>' +
        '<div class="bar"><i></i></div>' +
      '</div>' +
      '<button class="mini hidden" type="button">حفظ</button>';
    row.querySelector(".thumb").src = item.url;
    row.querySelector(".name").textContent = item.name;
    row.querySelector(".before").textContent = fmt(item.before);
    row.querySelector(".mini").addEventListener("click", function () {
      saveOne(item, row.querySelector(".mini"));
    });
    listEl.appendChild(row);
    item.row = row;
  }

  /* ---------- الخيارات ---------- */

  $("#sizeChips").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    Array.prototype.forEach.call(this.children, function (c) { c.classList.remove("on"); });
    b.classList.add("on");
    targetBytes = parseInt(b.getAttribute("data-kb"), 10) * 1024;
  });

  $("#dimChips").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    Array.prototype.forEach.call(this.children, function (c) { c.classList.remove("on"); });
    b.classList.add("on");
    maxDim = parseInt(b.getAttribute("data-dim"), 10);
  });

  /* ---------- الضغط ---------- */

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("مش قادر أقرا الصورة")); };
      img.src = src;
    });
  }

  function toBlob(canvas, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob); else reject(new Error("مش قادر أضغط الصورة"));
      }, "image/jpeg", quality);
    });
  }

  function drawTo(img, limit) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    if (limit && Math.max(w, h) > limit) {
      var k = limit / Math.max(w, h);
      w = Math.round(w * k);
      h = Math.round(h * k);
    }
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, w);
    canvas.height = Math.max(1, h);
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  /* بيحاول يلاقي أقل جودة لسه تحت الحجم المطلوب، ولو مش ممكن بيصغّر الأبعاد. */
  function compress(img, target, limit) {
    var canvas = drawTo(img, limit);
    if (!target) {
      return toBlob(canvas, 0.9).then(function (blob) {
        return { blob: blob, w: canvas.width, h: canvas.height };
      });
    }
    var lo = 0.3, hi = 0.92, best = null, tries = 0;

    function step() {
      if (tries++ >= 7 || hi - lo < 0.02) {
        if (best) return Promise.resolve(best);
        return shrink();
      }
      var q = (lo + hi) / 2;
      return toBlob(canvas, q).then(function (blob) {
        if (blob.size <= target) { best = { blob: blob, w: canvas.width, h: canvas.height }; lo = q; }
        else { hi = q; }
        return step();
      });
    }

    function shrink() {
      var scale = 0.82;
      var tries2 = 0;
      function attempt() {
        if (tries2++ > 6) {
          return toBlob(canvas, 0.5).then(function (b) {
            return { blob: b, w: canvas.width, h: canvas.height };
          });
        }
        var c = drawTo(img, Math.round((limit || Math.max(img.naturalWidth, img.naturalHeight)) * scale));
        return toBlob(c, 0.65).then(function (blob) {
          if (blob.size <= target) return { blob: blob, w: c.width, h: c.height };
          scale *= 0.8;
          return attempt();
        });
      }
      return attempt();
    }

    return step();
  }

  function setRowState(item, text, pct) {
    var after = item.row.querySelector(".after");
    if (text) after.textContent = text;
    if (typeof pct === "number") item.row.querySelector(".bar i").style.width = pct + "%";
  }

  goBtn.addEventListener("click", function () {
    if (busy) return;
    var queue = items.filter(function (it) { return it.state !== "done"; });
    if (!queue.length) return;
    busy = true;
    goBtn.disabled = true;
    goBtn.textContent = "جاري الضغط…";

    var i = 0;
    function next() {
      if (i >= queue.length) {
        busy = false;
        goBtn.disabled = false;
        goBtn.textContent = "اضغط الصور تاني";
        updateActions();
        log("ALL_DONE count=" + items.length);
        if (smokeMode) {
          setTimeout(function () { log("SMOKE_CLICK_SAVE"); saveBtn.click(); }, 600);
        }
        return;
      }
      var item = queue[i++];
      setRowState(item, "…", 15);
      loadImage(item.url)
        .then(function (img) {
          var w = img.naturalWidth, h = img.naturalHeight;
          var withinLimit = !maxDim || Math.max(w, h) <= maxDim;
          if (targetBytes && item.before <= targetBytes && withinLimit) {
            /* أصغر من المطلوب أصلاً: بنسلّمها زي ما هي بدل ما نقلل جودتها */
            item.blob = item.file;
            item.after = item.before;
            item.state = "same";
            setRowState(item, fmt(item.after) + " (زي ما هي)", 100);
            item.row.querySelector(".after").classList.remove("bad");
            item.row.querySelector(".mini").classList.remove("hidden");
            return null;
          }
          return compress(img, targetBytes, maxDim).then(function (out) {
            item.blob = out.blob;
            item.after = out.blob.size;
            item.state = "done";
            var pct = Math.max(0, Math.min(100, Math.round(100 - (out.blob.size / item.before) * 100)));
            setRowState(item, fmt(item.after) + " · أقل " + pct + "%", pct);
            if (out.blob.size > item.before) item.row.querySelector(".after").classList.add("bad");
            item.row.querySelector(".mini").classList.remove("hidden");
            log("ITEM bytes=" + out.blob.size + " before=" + item.before + " w=" + out.w + " h=" + out.h);
          });
        })
        .catch(function (err) {
          setRowState(item, "فشلت", 0);
          log("ITEM_FAIL " + (err && err.message ? err.message : err));
        })
        .then(function () { setTimeout(next, 60); });
    }
    next();
  });

  function updateActions() {
    var ready = items.filter(function (it) { return it.blob; });
    actionsEl.classList.toggle("hidden", items.length === 0);
    saveBtn.classList.toggle("hidden", ready.length === 0);
    saveBtn.textContent = ready.length > 1 ? ("حفظ " + ready.length + " صور في التنزيلات") : "حفظ في التنزيلات";
  }

  /* ---------- الحفظ ---------- */

  function toBase64(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var s = String(fr.result || "");
        var i = s.indexOf(",");
        resolve(i >= 0 ? s.substring(i + 1) : "");
      };
      fr.onerror = function () { reject(new Error("مش قادر أقرا الملف")); };
      fr.readAsDataURL(blob);
    });
  }

  function outName(name) {
    var base = name.replace(/\.[^.]+$/, "");
    if (base.length > 60) base = base.substring(0, 60);
    return base + "-مضغوط.jpg";
  }

  function saveOne(item, btn) {
    if (!item.blob) return Promise.resolve();
    if (btn) { btn.disabled = true; btn.textContent = "…"; }
    return toBase64(item.blob).then(function (b64) {
      if (window.Android && Android.save) {
        Android.save(b64, outName(item.name), "image/jpeg");
      } else {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(item.blob);
        a.download = outName(item.name);
        a.click();
      }
      if (btn) { btn.textContent = "اتحفظت"; }
      log("SAVED name=" + outName(item.name) + " bytes=" + item.blob.size);
    }).catch(function (e) {
      if (btn) { btn.disabled = false; btn.textContent = "حفظ"; }
      log("SAVE_FAIL " + (e && e.message ? e.message : e));
    });
  }

  saveBtn.addEventListener("click", function () {
    var ready = items.filter(function (it) { return it.blob; });
    var i = 0;
    saveBtn.disabled = true;
    function next() {
      if (i >= ready.length) {
        saveBtn.disabled = false;
        saveBtn.textContent = "اتحفظت في التنزيلات ✓";
        return;
      }
      saveOne(ready[i++]).then(function () { setTimeout(next, 250); });
    }
    next();
  });

  /* ---------- اختبار الجهاز ---------- */

  /* Test mode: the emulator run has no way to tap the system picker, so the
     page draws a photo, adds it to the list and presses the same buttons a
     person would. Everything after that is the real path. */
  function smokePhoto() {
    var c = document.createElement("canvas");
    c.width = 1600;
    c.height = 1200;
    var x = c.getContext("2d");
    var g = x.createLinearGradient(0, 0, 0, 1200);
    g.addColorStop(0, "#2b6cb0");
    g.addColorStop(1, "#f6ad55");
    x.fillStyle = g;
    x.fillRect(0, 0, 1600, 1200);
    for (var i = 0; i < 900; i++) {
      x.fillStyle = "rgba(255,255,255," + (0.05 + Math.random() * 0.5) + ")";
      x.beginPath();
      x.arc(Math.random() * 1600, Math.random() * 1200, 6 + Math.random() * 60, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = "#102a43";
    x.fillRect(180, 720, 520, 380);
    x.fillStyle = "#f0f4f8";
    x.font = "bold 90px sans-serif";
    x.fillText("1600x1200", 220, 940);
    return c;
  }

  function runSmoke() {
    if (!window.Android || !Android.isTest || !Android.isTest()) { log("NOT_TEST_MODE"); return; }
    var fromDevice = Android.testImage ? Android.testImage() : "";
    if (fromDevice) {
      log("TEST_IMAGE_BYTES=" + Math.round(fromDevice.length * 0.75));
      fetch("data:image/jpeg;base64," + fromDevice)
        .then(function (r) { return r.blob(); })
        .then(function (blob) { startSmoke(new File([blob], "smoke-source.jpg", { type: "image/jpeg" })); })
        .catch(function (e) { log("FAIL " + (e && e.message ? e.message : e)); });
      return;
    }
    log("TEST_IMAGE_SYNTHESIZED");
    smokePhoto().toBlob(function (blob) {
      startSmoke(new File([blob], "smoke-source.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.95);
  }

  function startSmoke(file) {
    smokeMode = true;
    addFiles([file]);
    log("PICKED bytes=" + file.size);
    setTimeout(function () { log("SMOKE_CLICK_COMPRESS"); goBtn.click(); }, 500);
  }

  window.addEventListener("load", function () {
    setTimeout(runSmoke, 400);
  });
})();
