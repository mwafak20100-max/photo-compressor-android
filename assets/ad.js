/* الشريط الصغير تحت: وحدة Adsterra 320x50 اللي على الموقع نفسه.
   التاج بيتحط في الصفحة مباشرة (مش جوّه iframe من عندنا) زي شروطهم. */
(function () {
  "use strict";
  var KEY = "2b019b735a52c1726fef1cb8e91ead0f";
  var slot = document.getElementById("adslot");
  if (!slot) return;

  var conf = document.createElement("script");
  conf.type = "text/javascript";
  conf.text = "atOptions = {'key':'" + KEY + "','format':'iframe','height':50,'width':320,'params':{}};";
  slot.appendChild(conf);

  var tag = document.createElement("script");
  tag.type = "text/javascript";
  tag.src = "https://bauval.org/22/" + KEY;
  tag.async = true;
  slot.appendChild(tag);

  /* بيقولنا الشريط طلع ولا لأ، عشان اختبار الجهاز يشوفه في اللوج. */
  setTimeout(function () {
    var frames = slot.querySelectorAll("iframe");
    var h = 0;
    for (var i = 0; i < frames.length; i++) h = Math.max(h, frames[i].offsetHeight || 0);
    console.log("COMPRESS_SMOKE_AD frames=" + frames.length + " height=" + h);
  }, 9000);
})();
