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
