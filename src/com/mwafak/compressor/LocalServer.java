package com.mwafak.compressor;

import android.content.Context;
import android.content.res.AssetManager;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.HashMap;
import java.util.Map;

/* سيرفر صغير جوّه التطبيق على 127.0.0.1، بيقدّم صفحة التطبيق من الـ assets.
   كده الصفحة بتفتح كأنها موقع حقيقي، والصور بتتضغط على الجهاز من غير أي رفع. */
public class LocalServer {

    private static final Map<String, String> TYPES = new HashMap<String, String>();

    static {
        TYPES.put("html", "text/html; charset=utf-8");
        TYPES.put("js", "application/javascript; charset=utf-8");
        TYPES.put("json", "application/json; charset=utf-8");
        TYPES.put("css", "text/css; charset=utf-8");
        TYPES.put("png", "image/png");
        TYPES.put("webp", "image/webp");
        TYPES.put("jpg", "image/jpeg");
        TYPES.put("svg", "image/svg+xml");
        TYPES.put("txt", "text/plain; charset=utf-8");
    }

    private final AssetManager assets;
    private ServerSocket socket;
    private volatile boolean running = true;
    private int port;

    public LocalServer(Context c) {
        assets = c.getApplicationContext().getAssets();
    }

    public void start() throws IOException {
        socket = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
        port = socket.getLocalPort();
        Thread t = new Thread(new Runnable() {
            public void run() { loop(); }
        });
        t.setDaemon(true);
        t.start();
    }

    public int getPort() { return port; }

    public void stop() {
        running = false;
        try { if (socket != null) socket.close(); } catch (IOException ignored) { }
    }

    private void loop() {
        while (running) {
            try {
                final Socket s = socket.accept();
                Thread th = new Thread(new Runnable() {
                    public void run() {
                        try { handle(s); }
                        catch (Exception ignored) { }
                        finally { try { s.close(); } catch (IOException ignored) { } }
                    }
                });
                th.setDaemon(true);
                th.start();
            } catch (IOException e) {
                if (!running) return;
            }
        }
    }

    private void handle(Socket s) throws IOException {
        InputStream raw = s.getInputStream();
        StringBuilder head = new StringBuilder();
        int c;
        while ((c = raw.read()) != -1) {
            head.append((char) c);
            int n = head.length();
            if (n >= 4 && head.charAt(n - 4) == '\r' && head.charAt(n - 3) == '\n'
                    && head.charAt(n - 2) == '\r' && head.charAt(n - 1) == '\n') break;
            if (n > 16384) break;
        }
        String[] lines = head.toString().split("\r\n");
        if (lines.length == 0) return;
        String[] parts = lines[0].split(" ");
        if (parts.length < 2) return;
        String path = parts[1];
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        if (path.equals("/")) path = "/index.html";
        if (path.endsWith("/")) path = path + "index.html";

        OutputStream out = s.getOutputStream();
        try {
            serveAsset(out, path);
        } catch (Exception e) {
            send(out, 500, "text/plain; charset=utf-8", ("error: " + e).getBytes("UTF-8"));
        }
    }

    private void serveAsset(OutputStream out, String path) throws IOException {
        String name = path.startsWith("/") ? path.substring(1) : path;
        if (name.contains("..")) {
            send(out, 400, "text/plain; charset=utf-8", "bad path".getBytes("UTF-8"));
            return;
        }
        InputStream in;
        try {
            in = assets.open(name);
        } catch (IOException e) {
            send(out, 404, "text/plain; charset=utf-8", "not found".getBytes("UTF-8"));
            return;
        }
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[16384];
        int r;
        while ((r = in.read(chunk)) != -1) buf.write(chunk, 0, r);
        in.close();
        send(out, 200, typeOf(name), buf.toByteArray());
    }

    private void send(OutputStream out, int code, String type, byte[] body) throws IOException {
        String reason = code == 200 ? " OK" : code == 404 ? " Not Found"
                : code == 400 ? " Bad Request" : " Error";
        String head = "HTTP/1.1 " + code + reason + "\r\n"
                + "Content-Type: " + type + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: no-store\r\nConnection: close\r\n\r\n";
        out.write(head.getBytes("UTF-8"));
        out.write(body);
        out.flush();
    }

    private String typeOf(String name) {
        int dot = name.lastIndexOf('.');
        String ext = dot >= 0 ? name.substring(dot + 1).toLowerCase() : "";
        String t = TYPES.get(ext);
        return t == null ? "application/octet-stream" : t;
    }
}
