package com.littlelibrary.xiaoshu;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.*;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.net.Uri;
import android.os.*;
import android.print.*;
import android.provider.OpenableColumns;
import android.speech.tts.*;
import android.util.Base64;
import android.webkit.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** The same pages as on the computer, with the phone's files, voice and speaker behind them. */
public class MainActivity extends Activity {
    private static final String HOME = "https://little.library/"; // never leaves the phone: every request is answered below
    private static final List<String> BOOKS = Arrays.asList("epub", "pdf", "txt", "md", "html", "htm", "xhtml", "docx");
    private static MainActivity live;

    private WebView web, paper; private Speech speech; private Voice natural; private final Fetch update = new Fetch();  private TextToSpeech plain; private boolean plainReady;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService files = Executors.newSingleThreadExecutor(), voice = Executors.newSingleThreadExecutor(), net = Executors.newSingleThreadExecutor();
    private final Map<String, byte[]> sounds = new ConcurrentHashMap<>(); private final Set<String> audio = ConcurrentHashMap.newKeySet();
    private final Map<Integer, Picked> asking = new HashMap<>(); private int codes = 10; private volatile boolean playing;
    private interface Picked { void got(Intent data) throws Exception; }

    /* ---------- the window ---------- */
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); live = this; natural = new Voice(root("speech")); speech = new Speech(getApplicationContext(), natural);
        web = new WebView(this); web.setBackgroundColor(0xFF12062A); setContentView(web);
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return answer(r); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { open(r.getUrl().toString()); return true; }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; } // out of memory: start the page again, everything is saved
        });
        web.setWebChromeClient(new WebChromeClient());
        web.loadUrl(HOME + "index.html"); called(getIntent());
    }
    private boolean read, pageReady; // opened from a reminder
    private void called(Intent i) { if (i != null && "installing".equals(i.getAction())) { installing(i); return; } if (i == null || !"read".equals(i.getAction())) return; i.setAction(null); Bell.quiet(this); read = true; if (pageReady) start(); }
    private void start() { if (read) { read = false; js("hostEvent('remind','read')"); } }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); called(i); }
    private int bellAsk = -1; // the page is waiting to hear if reminders may ring
    private void bells(int n) { if (Build.VERSION.SDK_INT >= 33 && !Bell.allowed(this) && bellAsk < 0) { bellAsk = n; requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2); } else js("hostDone(" + n + ",'" + (Bell.allowed(this) ? "ok" : "quiet") + "')"); }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { super.onRequestPermissionsResult(c, p, r); if (c == 2 && bellAsk >= 0) { int n = bellAsk; bellAsk = -1; js("hostDone(" + n + ",'" + (Bell.allowed(this) ? "ok" : "quiet") + "')"); } }
    @Override public void onBackPressed() { web.evaluateJavascript("window.hostBack ? hostBack() : false", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }
    @Override protected void onStop() { super.onStop(); web.evaluateJavascript("window.hostSave && hostSave()", null); }
    @Override protected void onDestroy() {
        if (live == this) live = null; stopService(new Intent(this, PlayService.class)); if (plain != null) plain.shutdown();
        web.destroy(); files.shutdown(); natural.fetch.stop = update.stop = true; net.shutdownNow(); voice.execute(speech::close); voice.shutdown(); super.onDestroy();
    }
    static void press(String what) { MainActivity a = live; if (a != null) a.main.post(() -> a.js("window.hostPress && hostPress(" + JSONObject.quote(what) + ")")); }
    private void js(String code) { main.post(() -> { if (!isDestroyed()) web.evaluateJavascript(code, null); }); }
    private void open(String url) { if (url.startsWith("https://")) try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (ActivityNotFoundException ignored) {} }

    /* ---------- pages, books and audio for the window ---------- */
    private static final Map<String, String> MIME = new HashMap<>();
    static { String[] m = {"html", "text/html", "js", "text/javascript", "mjs", "text/javascript", "css", "text/css", "json", "application/json", "txt", "text/plain", "woff2", "font/woff2", "wasm", "application/wasm", "pdf", "application/pdf", "mp3", "audio/mpeg"}; for (int i = 0; i < m.length; i += 2) MIME.put(m[i], m[i + 1]); }
    private static WebResourceResponse no(int code) { return new WebResourceResponse("text/plain", "utf-8", code, "No", new HashMap<>(), new ByteArrayInputStream(new byte[0])); }
    private WebResourceResponse answer(WebResourceRequest r) {
        Uri u = r.getUrl(); if (!"little.library".equals(u.getHost())) return no(404);
        String p = u.getPath() == null ? "" : u.getPath().substring(1);
        try {
            if (p.startsWith("pcm/")) { byte[] b = sounds.remove(p.substring(4)); return b == null ? no(404) : new WebResourceResponse("application/octet-stream", null, new ByteArrayInputStream(b)); }
            if (p.startsWith("cache/")) { File f = cached(p.substring(6)); return f.exists() ? new WebResourceResponse("audio/mpeg", null, new FileInputStream(f)) : no(404); }
            if (p.startsWith("book/")) { File f = original(p.substring(5)); return f == null ? no(404) : new WebResourceResponse("application/octet-stream", null, new FileInputStream(f)); }
            if (p.startsWith("audio/")) return audio(u.getLastPathSegment(), r.getRequestHeaders());
            String ext = p.substring(p.lastIndexOf('.') + 1), type = MIME.containsKey(ext) ? MIME.get(ext) : "application/octet-stream";
            return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, getAssets().open("www/" + p));
        } catch (Exception e) { return no(404); }
    }
    private WebResourceResponse audio(String uri, Map<String, String> h) throws IOException { // an audiobook, from any second
        if (uri == null || !audio.contains(uri)) return no(403);
        AssetFileDescriptor d = getContentResolver().openAssetFileDescriptor(Uri.parse(uri), "r"); long size = d.getLength(), a = 0, b;
        if (size < 0) size = d.getParcelFileDescriptor().getStatSize();
        b = size - 1; String range = null; for (Map.Entry<String, String> e : h.entrySet()) if (e.getKey().equalsIgnoreCase("range")) range = e.getValue();
        if (range != null && range.startsWith("bytes=")) { String[] x = range.substring(6).split("-"); if (!x[0].isEmpty()) a = Long.parseLong(x[0]); if (x.length > 1 && !x[1].isEmpty()) b = Math.min(b, Long.parseLong(x[1])); }
        FileInputStream in = d.createInputStream(); in.getChannel().position(d.getStartOffset() + a); final long[] left = {b - a + 1};
        InputStream part = new FilterInputStream(in) {
            @Override public int read() throws IOException { if (left[0] <= 0) return -1; int c = in.read(); if (c >= 0) left[0]--; return c; }
            @Override public int read(byte[] o, int at, int n) throws IOException { if (left[0] <= 0) return -1; int k = in.read(o, at, (int) Math.min(n, left[0])); if (k > 0) left[0] -= k; return k; }
            @Override public int available() { return (int) Math.min(left[0], 1 << 16); }
        };
        Map<String, String> out = new HashMap<>(); out.put("Accept-Ranges", "bytes"); out.put("Content-Length", String.valueOf(b - a + 1)); if (range != null) out.put("Content-Range", "bytes " + a + "-" + b + "/" + size);
        String type = getContentResolver().getType(Uri.parse(uri)); if (type == null || !type.startsWith("audio/")) type = "audio/mpeg";
        return new WebResourceResponse(type, null, range == null ? 200 : 206, range == null ? "OK" : "Partial Content", out, part);
    }

    /* ---------- files ---------- */
    private File root(String p) { return new File(getFilesDir(), p); }
    private File cached(String key) throws IOException { if (!key.matches("[0-9a-f]{40}")) throw new IOException("key"); return new File(getCacheDir(), "voice/" + key + ".mp3"); }
    private File shelf(String id) { File d = root("books/" + id.replaceAll("[^\\w-]", "")); d.mkdirs(); return d; }
    private File original(String id) { File[] f = shelf(id).listFiles((d, n) -> n.startsWith("original.")); return f == null || f.length == 0 ? null : f[0]; }
    private void trim() { // old speech goes first past 600 MB; it can always be made again
        File[] f = new File(getCacheDir(), "voice").listFiles(); if (f == null) return; long n = 0; for (File x : f) n += x.length(); if (n < 600_000_000L) return;
        Arrays.sort(f, (a, b) -> Long.compare(a.lastModified(), b.lastModified())); for (File x : f) { if (n < 500_000_000L) break; n -= x.length(); x.delete(); }
    }
    private JSONObject keep(String id, String name, File from) throws Exception {
        String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        if (!BOOKS.contains(ext)) { from.delete(); throw new IOException("type"); }
        Files.remove(shelf(id)); File to = new File(shelf(id), "original." + ext); if (!from.renameTo(to)) throw new IOException("could not save");
        return new JSONObject().put("name", name).put("ext", ext);
    }
    private String nameOf(Uri u) { try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0); } catch (Exception ignored) {} return "file"; }
    private File bring(Uri u, String as) throws IOException { File f = new File(getCacheDir(), as); try (InputStream in = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(f)) { Files.copy(in, o, null); } return f; }
    private void ask(Intent i, Picked p) { main.post(() -> { int c = codes++; asking.put(c, p); try { startActivityForResult(i, c); } catch (ActivityNotFoundException e) { asking.remove(c); run(files, () -> p.got(null)); } }); }
    @Override protected void onActivityResult(int code, int result, Intent d) { Picked p = asking.remove(code); if (p != null) run(files, () -> p.got(result == RESULT_OK ? d : null)); }
    private static Intent pick(boolean many, String... types) { Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(types.length == 1 ? types[0] : "*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, many); if (types.length > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, types); return i; }
    private interface Job { void run() throws Exception; }
    private void run(ExecutorService on, Job j) { try { on.execute(() -> { try { j.run(); } catch (Exception e) { android.util.Log.w("library", e); } }); } catch (RejectedExecutionException ignored) {} }

    private JSONObject free(String id, String url) throws Exception {
        if (!url.startsWith("https://")) throw new IOException("url");
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection(); c.setConnectTimeout(20000); c.setReadTimeout(30000);
        if (c.getResponseCode() != 200) throw new IOException("site " + c.getResponseCode());
        File f = new File(getCacheDir(), "free"); try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(f)) { Files.copy(in, o, null); } finally { c.disconnect(); }
        byte[] h = new byte[4]; try (InputStream in = new FileInputStream(f)) { if (in.read(h) < 4) throw new IOException("empty"); }
        String s = new String(h, StandardCharsets.ISO_8859_1), ext = s.equals("%PDF") ? "pdf" : s.startsWith("PK") ? "epub" : null; if (ext == null) throw new IOException("not a book file");
        return keep(id, "free-copy." + ext, f);
    }

    /* ---------- updates ---------- */
    private Files.Step slowly(String name) { long[] last = {0}; return x -> { long t = SystemClock.uptimeMillis(); if (t - last[0] > 300) { last[0] = t; js("hostEvent('" + name + "'," + x + ")"); } }; }
    private JSONObject news() throws Exception { // what the download page has
        HttpURLConnection c = (HttpURLConnection) new URL(Fetch.PAGE + "latest/download/latest.json").openConnection(); c.setConnectTimeout(20000); c.setReadTimeout(30000); c.setUseCaches(false);
        try { if (c.getResponseCode() != 200) throw new IOException("site " + c.getResponseCode()); return new JSONObject(new String(Files.read(c.getInputStream()), StandardCharsets.UTF_8)); } finally { c.disconnect(); }
    }
    private void install(File f) throws IOException { // Android checks that it comes from the same maker, then asks the person
        PackageInstaller i = getPackageManager().getPackageInstaller(); PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL); p.setAppPackageName(getPackageName()); p.setSize(f.length()); int id = i.createSession(p);
        try (PackageInstaller.Session s = i.openSession(id)) {
            try (InputStream in = new FileInputStream(f); OutputStream o = s.openWrite("app", 0, f.length())) { Files.copy(in, o, null); s.fsync(o); }
            Intent back = new Intent(this, MainActivity.class).setAction("installing"); s.commit(PendingIntent.getActivity(this, 7, back, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
        }
    }
    private void installing(Intent i) {
        int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE); if (s == PackageInstaller.STATUS_SUCCESS) return;
        if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) { Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT); if (ask != null) startActivity(ask); return; }
        String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE); js("hostEvent('updateFailed'," + JSONObject.quote(s == PackageInstaller.STATUS_FAILURE_ABORTED ? "" : m == null ? "error " + s : m) + ")");
    }

    /* ---------- what the page may ask for ---------- */
    private final class Bridge {
        private void ok(int n, Object v) { js("hostDone(" + n + "," + (v == null ? "null" : v instanceof String ? JSONObject.quote((String) v) : v.toString()) + ")"); }
        private void bad(int n, Throwable e) { js("hostDone(" + n + ",null," + JSONObject.quote(e instanceof OutOfMemoryError ? "the phone is out of memory" : String.valueOf(e.getMessage())) + ")"); }
        @JavascriptInterface public void ask(int n, String name, String args) {
            ExecutorService on = name.equals("synth") ? voice : name.equals("free") || name.equals("getVoice") || name.endsWith("Update") ? net : files;
            try { on.execute(() -> { try { act(n, name, new JSONArray(args)); } catch (Exception | OutOfMemoryError | LinkageError e) { bad(n, e); } }); } catch (RejectedExecutionException e) { bad(n, e); }
        }
        private Picked then(int n, Picked p) { return d -> { if (d == null) { ok(n, null); return; } try { p.got(d); } catch (Exception e) { bad(n, e); } }; }
        private void save(int n, String name, String type, Job2 j) { ask0(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), then(n, d -> { try (OutputStream o = getContentResolver().openOutputStream(d.getData(), "wt")) { j.to(o); } ok(n, nameOf(d.getData())); })); }
        private void ask0(Intent i, Picked p) { MainActivity.this.ask(i, p); }
        private void act(int n, String name, JSONArray a) throws Exception {
            switch (name) {
                case "start": {
                    trim(); Files.remove(root("voice")); // the old voice file of 1.0 and 1.1
                    String s = null; List<File> all = new ArrayList<>(); all.add(root("library.json")); File[] b = root("backups").listFiles(); if (b != null) { Arrays.sort(b, Collections.reverseOrder()); all.addAll(Arrays.asList(b)); }
                    for (File f : all) try { s = Files.text(f); new JSONObject(s); break; } catch (Exception e) { s = null; }
                    ok(n, new JSONObject().put("state", s == null ? JSONObject.NULL : new JSONObject(s)).put("version", getPackageManager().getPackageInfo(getPackageName(), 0).versionName)); break; }
                case "save": {
                    byte[] b = a.getString(0).getBytes(StandardCharsets.UTF_8); Files.write(root("library.json"), b); Files.write(root("backups/" + a.getString(1) + ".json"), b);
                    File[] k = root("backups").listFiles(); if (k != null && k.length > 14) { Arrays.sort(k); for (int i = 0; i < k.length - 14; i++) k[i].delete(); }
                    ok(n, true); break; }
                case "pickBook": ask0(pick(false, "*/*"), then(n, d -> { String as = nameOf(d.getData()); ok(n, keep(a.getString(0), as, bring(d.getData(), "coming"))); })); break;
                case "giveBook": { File f = new File(getCacheDir(), "coming"); Files.write(f, Base64.decode(a.getString(2), Base64.DEFAULT)); ok(n, keep(a.getString(0), a.getString(1), f)); break; }
                case "free": ok(n, MainActivity.this.free(a.getString(0), a.getString(1))); break;
                case "readText": { File f = new File(shelf(a.getString(0)), "text.json"); ok(n, f.exists() ? Files.text(f) : null); break; }
                case "writeText": Files.write(new File(shelf(a.getString(0)), "text.json"), a.getString(1).getBytes(StandardCharsets.UTF_8)); ok(n, true); break;
                case "shelves": { JSONArray o = new JSONArray(); String[] l = root("books").list(); if (l != null) for (String id : l) if (original(id) != null) o.put(id); ok(n, o); break; }
                case "removeBook": Files.remove(shelf(a.getString(0))); ok(n, true); break;
                case "pickAudio": ask0(pick(true, "audio/*", "video/mp4", "application/octet-stream"), then(n, d -> {
                    List<Uri> us = new ArrayList<>(); if (d.getClipData() != null) for (int i = 0; i < d.getClipData().getItemCount(); i++) us.add(d.getClipData().getItemAt(i).getUri()); else us.add(d.getData());
                    JSONArray o = new JSONArray(); for (Uri u : us) { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); o.put(new JSONObject().put("path", u.toString()).put("name", nameOf(u).replaceAll("\\.[^.]{2,4}$", ""))); }
                    ok(n, o); })); break;
                case "allowAudio": { JSONArray l = a.getJSONArray(0), o = new JSONArray(); for (int i = 0; i < l.length(); i++) { String u = l.getString(i); boolean there = false; if (u.startsWith("content://")) try (ParcelFileDescriptor p = getContentResolver().openFileDescriptor(Uri.parse(u), "r")) { there = p != null; audio.add(u); } catch (Exception ignored) {} o.put(there); } ok(n, o); break; }
                case "synth": {
                    String key = a.getString(0); byte[] b = speech.say(a.getJSONArray(1), a.getString(2), a.optInt(3, 5)); sounds.put(key, b); ok(n, b.length / 88200.0); break; }
                case "voiceInfo": ok(n, new JSONObject().put("en", natural.have("en")).put("zh", natural.have("zh"))); break;
                case "getVoice": natural.get(a.getString(0), slowly("voice")); ok(n, true); break;
                case "checkUpdate": ok(n, news()); break;
                case "getUpdate": {
                    JSONObject u = news().getJSONObject("android").getJSONObject(Build.SUPPORTED_ABIS[0].equals("arm64-v8a") ? "arm64" : "arm"); File f = new File(getCacheDir(), "update/new.apk");
                    update.get(u.getString("url"), u.getLong("size"), u.getString("sha256"), f, slowly("update")); install(f); ok(n, true); break; }
                case "store": Files.write(cached(a.getString(0)), Base64.decode(a.getString(1), Base64.DEFAULT)); ok(n, true); break;
                case "saveAudio": { JSONArray l = a.getJSONArray(1); save(n, a.getString(0) + ".mp3", "audio/mpeg", o -> { for (int i = 0; i < l.length(); i++) o.write(Files.read(cached(l.getString(i)))); }); break; }
                case "exportAll": save(n, "little-library-backup.json", "application/json", o -> o.write(a.getString(0).getBytes(StandardCharsets.UTF_8))); break;
                case "importAll": ask0(pick(false, "*/*"), then(n, d -> { String s = new String(Files.read(getContentResolver().openInputStream(d.getData())), StandardCharsets.UTF_8); JSONObject o = new JSONObject(s); if (!"little-library".equals(o.optString("app"))) throw new IOException("not a backup"); ok(n, o); })); break;
                case "cache": ok(n, Files.size(new File(getCacheDir(), "voice"))); break;
                case "clearCache": Files.remove(new File(getCacheDir(), "voice")); ok(n, true); break;
                case "savePdf": { String html = a.getString(0), title = a.getString(1); main.post(() -> print(html, title)); ok(n, null); break; }
                case "awake": main.post(() -> awake(a.optBoolean(0), a.optString(1), a.optString(2))); ok(n, true); break;
                case "reminders": {
                    List<String> times = new ArrayList<>(), words = new ArrayList<>(); JSONArray x = a.getJSONArray(0), w = a.getJSONArray(1);
                    for (int i = 0; i < x.length(); i++) if (x.getString(i).matches("([01]\\d|2[0-3]):[0-5]\\d")) times.add(x.getString(i));
                    for (int i = 0; i < w.length(); i++) words.add(w.getString(i));
                    Bell.set(MainActivity.this, times, words); if (times.isEmpty()) ok(n, "ok"); else main.post(() -> bells(n)); break; }
                case "ready": main.post(() -> { pageReady = true; start(); }); ok(n, true); break;
                case "link": { String u = a.getString(0); main.post(() -> open(u)); ok(n, true); break; }
                case "plain": { String t = a.getString(0), l = a.getString(1); double r = a.getDouble(2); main.post(() -> plain(n, t, l, (float) r)); break; }
                case "hushPlain": main.post(() -> { if (plain != null) plain.stop(); }); ok(n, true); break;
                default: throw new IOException("no");
            }
        }
        private void plain(int n, String t, String l, float r) { // the phone's own voice
            if (!plainReady) { if (plain == null) plain = new TextToSpeech(MainActivity.this, s -> { plainReady = s == TextToSpeech.SUCCESS; if (plainReady) plain(n, t, l, r); else { plain = null; bad(n, new IOException("this phone has no voice of its own")); } }); return; }
            plain.setOnUtteranceProgressListener(new UtteranceProgressListener() { @Override public void onStart(String i) {} @Override public void onDone(String i) { ok(Integer.parseInt(i), true); } @Override public void onError(String i) { bad(Integer.parseInt(i), new IOException("the phone's voice stopped")); } @Override public void onStop(String i, boolean x) { ok(Integer.parseInt(i), false); } });
            plain.setLanguage(Locale.forLanguageTag(l)); plain.setSpeechRate(r); plain.speak(t, TextToSpeech.QUEUE_FLUSH, null, String.valueOf(n));
        }
    }
    private interface Job2 { void to(OutputStream o) throws Exception; }

    private void awake(boolean on, String title, String line) {
        if (on && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && !getPreferences(0).getBoolean("asked", false)) { getPreferences(0).edit().putBoolean("asked", true).apply(); requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1); }
        if (!on && !playing) return; playing = on;
        Intent i = new Intent(this, PlayService.class).putExtra(PlayService.ON, on).putExtra(PlayService.TITLE, title).putExtra(PlayService.LINE, line);
        try { if (on) startForegroundService(i); else startService(i); } catch (IllegalStateException e) { android.util.Log.w("library", e); } // Android refused it in the background; the page goes on
    }
    private void print(String html, String title) { // Android's own print screen has "Save as PDF"
        paper = new WebView(this); paper.setWebViewClient(new WebViewClient() { @Override public void onPageFinished(WebView v, String u) { getSystemService(PrintManager.class).print(title, v.createPrintDocumentAdapter(title), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A5).build()); } });
        paper.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }
}
