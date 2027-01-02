package local.mailstorm.phone;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

/** Shows the Mailstorm screens and does the few things a web page cannot: storage, network and browser sign-in. */
public class MainActivity extends Activity {
  static final String HOME = "https://mailstorm.local/";
  private final ExecutorService work = Executors.newFixedThreadPool(10);
  private WebView web;
  private Vault vault;
  private ServerSocket server;

  @SuppressLint("SetJavaScriptEnabled")
  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    vault = new Vault(this);
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(19, 31, 88));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return page(r.getUrl()); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !r.getUrl().toString().startsWith(HOME); }
      @Override public void onPageFinished(WebView v, String u) { v.requestApplyInsets(); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    });
    web.addJavascriptInterface(new Bridge(), "Native");
    setContentView(web);
    if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
    else web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    web.setOnApplyWindowInsetsListener((v, in) -> {
      int top, bottom, keys;
      if (Build.VERSION.SDK_INT >= 30) {
        Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
        top = bars.top; bottom = bars.bottom; keys = in.getInsets(WindowInsets.Type.ime()).bottom;
      } else {
        top = in.getSystemWindowInsetTop(); bottom = in.getSystemWindowInsetBottom(); keys = 0;
        if (bottom > 150 * density()) { keys = bottom; bottom = 0; }
      }
      ViewGroup.MarginLayoutParams p = (ViewGroup.MarginLayoutParams) v.getLayoutParams();
      if (p.bottomMargin != keys) { p.bottomMargin = keys; v.setLayoutParams(p); }
      run("window.nativeInsets&&nativeInsets(" + top / density() + "," + (keys > 0 ? 0 : bottom / density()) + ")");
      return v.onApplyWindowInsets(in);
    });
    web.loadUrl(HOME + "index.html");
  }

  private float density() { return getResources().getDisplayMetrics().density; }
  private void run(String js) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); }); }
  private void reply(int id, boolean ok, String value) { run("nativeReply(" + id + "," + ok + "," + JSONObject.quote(value) + ")"); }

  private WebResourceResponse page(Uri u) {
    WebResourceResponse none = new WebResourceResponse("text/plain", "utf-8", 404, "Not found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    String path = u.getPath();
    if (!u.toString().startsWith(HOME) || path == null || path.contains("..") || path.equals("/key.json")) return none;
    String type = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
    try { return new WebResourceResponse(type, "utf-8", 200, "OK", new HashMap<>(), getAssets().open(path.substring(1))); } catch (IOException e) { return none; }
  }

  private static String text(InputStream in) throws IOException {
    if (in == null) return "";
    try (InputStream i = in) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n); return o.toString("UTF-8"); }
  }

  private synchronized void closeServer() { try { if (server != null) server.close(); } catch (IOException ignored) {} server = null; }

  class Bridge {
    private volatile String state;

    @JavascriptInterface public String version() { try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; } }
    @JavascriptInterface public String load() { return vault.load(); }
    @JavascriptInterface public boolean save(String text) { return vault.save(text); }
    @JavascriptInterface public String key() { try { return text(getAssets().open("key.json")); } catch (IOException e) { return ""; } }
    @JavascriptInterface public void awake(boolean on) { runOnUiThread(() -> { if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }); }

    @JavascriptInterface public void open(String url) {
      if (!url.startsWith("https://accounts.google.com/") && !url.startsWith("https://console.cloud.google.com/") && !url.startsWith("https://rathikeshav92-afk.github.io/mailstorm/")) return;
      runOnUiThread(() -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (ActivityNotFoundException e) { closeServer(); } });
    }

    @JavascriptInterface public void http(int id, String method, String url, String headers, String body) {
      work.execute(() -> {
        HttpURLConnection c = null;
        try {
          URL u = new URL(url);
          if (!u.getProtocol().equals("https") || !(u.getHost().equals("gmail.googleapis.com") || u.getHost().equals("oauth2.googleapis.com"))) throw new IOException("Not allowed");
          c = (HttpURLConnection) u.openConnection();
          c.setInstanceFollowRedirects(false); c.setConnectTimeout(20000); c.setReadTimeout(30000); c.setRequestMethod(method);
          JSONObject h = new JSONObject(headers);
          for (Iterator<String> i = h.keys(); i.hasNext(); ) { String k = i.next(); c.setRequestProperty(k, h.getString(k)); }
          if (method.equals("POST")) { byte[] b = body.getBytes(StandardCharsets.UTF_8); c.setDoOutput(true); c.setFixedLengthStreamingMode(b.length); try (OutputStream o = c.getOutputStream()) { o.write(b); } }
          int status = c.getResponseCode();
          reply(id, true, new JSONObject().put("status", status).put("body", text(status >= 400 ? c.getErrorStream() : c.getInputStream())).toString());
        } catch (Exception e) { reply(id, false, "Could not reach Google."); } finally { if (c != null) c.disconnect(); }
      });
    }

    /** Opens a one-time address on this phone that Google's page returns to. */
    @JavascriptInterface public void listen(int id, String expected) {
      work.execute(() -> {
        try {
          closeServer(); state = expected;
          synchronized (MainActivity.this) { server = new ServerSocket(0, 5, InetAddress.getByName("127.0.0.1")); server.setSoTimeout(5 * 60000); }
          try { startForegroundService(new Intent(MainActivity.this, SignInService.class)); } catch (RuntimeException ignored) {}
          reply(id, true, String.valueOf(server.getLocalPort()));
        } catch (Exception e) { reply(id, false, "This phone could not start the Google sign-in."); }
      });
    }

    @JavascriptInterface public void cancelSignIn() { closeServer(); }

    @JavascriptInterface public void awaitSignIn(int id) {
      final ServerSocket mine = server;
      work.execute(() -> {
        try {
          while (true) { Socket next = mine.accept(); try (Socket s = next) {
            s.setSoTimeout(5000);
            String line = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.US_ASCII)).readLine();
            String[] parts = line == null ? new String[0] : line.split(" ");
            Uri u = parts.length > 1 ? Uri.parse("http://127.0.0.1" + parts[1]) : Uri.EMPTY;
            boolean good = "/".equals(u.getPath()) && state != null && state.equals(u.getQueryParameter("state"));
            boolean code = good && u.getQueryParameter("code") != null;
            String html = "<!doctype html><meta name=viewport content='width=device-width'><title>Mailstorm</title><body style='background:#16296f;color:#fff;font:20px system-ui;display:grid;place-content:center;justify-items:center;gap:24px;height:90vh;text-align:center'><p>" + (code ? "Almost done." : "Sign-in was cancelled.") + "</p><a href='mailstorm://open' style='background:#dfe3ed;color:#111a42;padding:16px 28px;border-radius:6px;font-weight:700;text-decoration:none'>Go back to Mailstorm</a>";
            byte[] b = html.getBytes(StandardCharsets.UTF_8);
            OutputStream o = s.getOutputStream();
            o.write(((good ? "HTTP/1.1 200 OK" : "HTTP/1.1 404 Not Found") + "\r\nContent-Type: text/html; charset=utf-8\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Length: " + (good ? b.length : 0) + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            if (good) o.write(b);
            o.flush();
            if (good) { reply(id, true, u.getEncodedQuery()); return; }
          } catch (IOException e) { /* a connection that sent nothing; keep waiting for the real one */ } }
        } catch (Exception e) { reply(id, false, "Google sign-in did not finish. Try again."); }
        finally { closeServer(); stopService(new Intent(MainActivity.this, SignInService.class)); }
      });
    }
  }

  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() {
    web.evaluateJavascript("window.goBack?goBack():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
  }
  @Override protected void onDestroy() { closeServer(); work.shutdownNow(); if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
}
