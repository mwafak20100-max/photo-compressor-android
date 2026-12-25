package com.mwafak.compressor;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/* ضغط الصور: صفحة واحدة جوّه التطبيق، بتتقدّم من 127.0.0.1، والصورة بتتضغط
   على الجهاز نفسه. مفيش رفع لأي مكان ومفيش إنترنت مطلوب غير للإعلان الصغير
   اللي تحت. */
public class MainActivity extends Activity {

    private static final int PICK_FILE = 11;
    private static final String TEST_IMAGE_EXTRA = "com.mwafak.compressor.TEST_IMAGE";

    private WebView web;
    private LocalServer server;
    private ValueCallback<Uri[]> pending;
    private String testImagePath;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);

        try {
            server = new LocalServer(getApplicationContext());
            server.start();
        } catch (Exception e) {
            server = null;
        }

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.addJavascriptInterface(new Bridge(), "Android");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return openOutside(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return openOutside(req.getUrl().toString());
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                String text = message == null ? null : message.message();
                if (text != null && text.startsWith("COMPRESS_SMOKE_")) {
                    Log.i("CompressSmoke", text);
                    return true;
                }
                return super.onConsoleMessage(message);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams params) {
                if (pending != null) pending.onReceiveValue(null);
                pending = cb;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("image/*");
                    if (params != null && params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
                        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    }
                    startActivityForResult(Intent.createChooser(i, "اختار صور"), PICK_FILE);
                    return true;
                } catch (Exception e) {
                    pending = null;
                    return false;
                }
            }
        });

        web.setBackgroundColor(0xFFF4F6FA);
        setContentView(web);

        loadAppPage(getIntent());
    }

    private void loadAppPage(Intent intent) {
        testImagePath = intent == null ? null : intent.getStringExtra(TEST_IMAGE_EXTRA);
        if (testImagePath == null && intent != null && intent.getBooleanExtra("TEST", false)) {
            testImagePath = "auto";
        }
        int port = server == null ? 0 : server.getPort();
        if (port > 0) {
            web.loadUrl("http://127.0.0.1:" + port + "/index.html");
        } else {
            web.loadData("<html><body style='font-family:sans-serif;padding:24px'>"
                    + "التطبيق مش قادر يفتح صفحاته. اقفله وافتحه تاني.</body></html>",
                    "text/html; charset=utf-8", "UTF-8");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (web != null) loadAppPage(intent);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK_FILE) {
            Uri[] out = null;
            if (result == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    out = new Uri[clip.getItemCount()];
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        out[i] = clip.getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    out = new Uri[]{data.getData()};
                }
            }
            if (pending != null) {
                pending.onReceiveValue(out);
                pending = null;
            }
            return;
        }
        super.onActivityResult(request, result, data);
    }

    private boolean openOutside(String url) {
        if (url == null) return true;
        if (url.startsWith("http://127.0.0.1")) return false;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignored) {
        }
        return true;
    }

    private void toast(final String msg) {
        runOnUiThread(new Runnable() {
            public void run() { Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show(); }
        });
    }

    public class Bridge {
        /* The page makes the compressed file itself; the bytes come here as
           base64 and go straight into the phone's Downloads folder. */
        @JavascriptInterface
        public void save(String base64, String name, String mime) {
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                String where = write(bytes, name, mime);
                toast("اتحفظت في " + where + "/" + name);
            } catch (Exception e) {
                toast("مش قادر أحفظ الملف: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void failed(String message) {
            toast("الضغط فشل: " + message);
        }

        /* Test mode only: the emulator run asks the page to build a photo and
           push it through the same path a person would. */
        @JavascriptInterface
        public boolean isTest() {
            return testImagePath != null && testImagePath.length() > 0;
        }

        /* Test mode only: optional photo on the device. */
        @JavascriptInterface
        public String testImage() {
            if (testImagePath == null || testImagePath.length() == 0) return "";
            try {
                File f = new File(testImagePath);
                if (!f.exists()) return "";
                InputStream in = new FileInputStream(f);
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] chunk = new byte[32768];
                int r;
                while ((r = in.read(chunk)) != -1) buf.write(chunk, 0, r);
                in.close();
                return Base64.encodeToString(buf.toByteArray(), Base64.NO_WRAP);
            } catch (Exception e) {
                return "";
            }
        }
    }

    private String write(byte[] bytes, String name, String mime) throws Exception {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, mime);
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new Exception("no Downloads entry");
            OutputStream out = getContentResolver().openOutputStream(uri);
            if (out == null) throw new Exception("no stream");
            out.write(bytes);
            out.close();
            return "Downloads";
        }
        File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!dir.exists()) dir.mkdirs();
        File f = new File(dir, name);
        FileOutputStream out = new FileOutputStream(f);
        out.write(bytes);
        out.close();
        return "Downloads";
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
            return;
        }
        finish();
    }

    @Override
    protected void onDestroy() {
        if (server != null) server.stop();
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
        }
        super.onDestroy();
    }
}
