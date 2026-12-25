/* الشريط الصغير تحت: وحدة Adsterra 320x50 اللي على الموقع نفسه. التاج متحطوط
   في الصفحة نفسها (مش جوّه iframe من عندنا) زي ما شرطهم. الملف ده بس
   بيراقب: بيقولنا الشريط طلع ولا لأ، وبيسأل هل فيه شبكة أصلاً. */
(function () {
  "use strict";
  var slot = document.getElementById("adslot");
  if (!slot) return;

  fetch("https://example.com/favicon.ico", { mode: "no-cors" })
    .then(function () { console.log("COMPRESS_SMOKE_NET_OK"); })
    .catch(function (e) { console.log("COMPRESS_SMOKE_NET_FAIL " + (e && e.message ? e.message : e)); });

  /* Keep the creative inside the small box, whatever it tries to draw. */
  function clamp() {
    var f = slot.querySelectorAll("iframe");
    for (var i = 0; i < f.length; i++) {
      f[i].style.maxWidth = "320px";
      f[i].style.maxHeight = "50px";
      f[i].style.border = "0";
    }
  }
  [600, 1500, 3000, 6000].forEach(function (t) { setTimeout(clamp, t); });

  /* The banner does not always fill on the first try (the network can be
     slow or the ad server can answer with nothing), so keep looking for a
     while before saying it did not show. */
  var tries = 0, watch = setInterval(function () {
    tries++;
    var f = slot.querySelectorAll("iframe");
    var h = 0;
    for (var i = 0; i < f.length; i++) h = Math.max(h, f[i].offsetHeight || 0);
    if (h > 0) {
      clearInterval(watch);
      console.log("COMPRESS_SMOKE_AD_APPEARED frames=" + f.length + " height=" + h + " after_s=" + tries);
    }
    if (tries >= 50) clearInterval(watch);
  }, 500);

  setTimeout(function () {
    var frames = slot.querySelectorAll("iframe");
    var h = 0;
    for (var i = 0; i < frames.length; i++) h = Math.max(h, frames[i].offsetHeight || 0);
    var r = slot.getBoundingClientRect();
    console.log("COMPRESS_SMOKE_AD frames=" + frames.length + " height=" + h +
      " rect=" + Math.round(r.left) + "," + Math.round(r.top) + "," + Math.round(r.width) + "," + Math.round(r.height) +
      " vw=" + window.innerWidth + " vh=" + window.innerHeight);
  }, 9000);
})();
