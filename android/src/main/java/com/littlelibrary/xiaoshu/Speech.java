package com.littlelibrary.xiaoshu;

import ai.onnxruntime.*;
import android.content.Context;
import java.io.*;
import java.nio.*;
import java.nio.channels.FileChannel;
import java.util.*;
import org.json.*;

/** The voices: English is Supertonic 2, Chinese is a Piper voice. Both run on this phone only. */
final class Speech {
    private static final int RATE = 44100;
    private final OrtEnvironment env = OrtEnvironment.getEnvironment(); private final Map<String, OrtSession> open = new HashMap<>(); private final Map<String, float[]> styles = new HashMap<>(); private final Context app; private final Random dice = new Random();
    // The faster cores alone are usually best. Where that turns out slow, other numbers of cores are tried and the fastest is kept.
    private final List<Integer> tries = new ArrayList<>(); private final Map<Integer, Double> speed = new HashMap<>(); private int threads; private double sound, work; private boolean warm, settled;
    private final Voice files;
    Speech(Context c, Voice v) {
        app = c; files = v; int n = Runtime.getRuntime().availableProcessors(); threads = c.getSharedPreferences("speech", 0).getInt("cores", 0); settled = threads > 0;
        if (!settled) { int b = big(n); for (int t : new int[]{b > 0 ? Math.min(4, Math.max(2, b)) : Math.min(4, Math.max(1, n / 2)), 4, 2, Math.min(6, n * 3 / 4)}) if (t > 0 && t <= n && !tries.contains(t)) tries.add(t); threads = tries.get(0); }
    }
    private static int big(int n) { // cores faster than the slowest kind
        long[] f = new long[n]; long low = Long.MAX_VALUE; for (int i = 0; i < n; i++) { try (BufferedReader r = new BufferedReader(new FileReader("/sys/devices/system/cpu/cpu" + i + "/cpufreq/cpuinfo_max_freq"))) { f[i] = Long.parseLong(r.readLine().trim()); } catch (Exception e) { return 0; } low = Math.min(low, f[i]); }
        int k = 0; for (long x : f) if (x > low) k++; return k;
    }
    private void measured(double s, double w) {
        if (settled) return; if (!warm) { warm = true; return; } // the first run also sets the voice up
        sound += s; work += w; if (sound < 10) return;
        double x = sound / work; speed.put(threads, x); sound = work = 0; tries.remove((Integer) threads); int now = threads;
        if (x < 2.5 && !tries.isEmpty()) threads = tries.get(0); // fast enough needs no search
        else { for (Map.Entry<Integer, Double> e : speed.entrySet()) if (e.getValue() > speed.get(threads)) threads = e.getKey(); settled = true; app.getSharedPreferences("speech", 0).edit().putInt("cores", threads).apply(); }
        if (threads != now) { close(); warm = false; }
    }

    synchronized void close() { for (OrtSession s : open.values()) try { s.close(); } catch (OrtException ignored) {} open.clear(); }

    private OrtSession model(String name) throws OrtException, IOException {
        OrtSession s = open.get(name); if (s != null) return s;
        try (OrtSession.SessionOptions o = new OrtSession.SessionOptions(); FileInputStream in = new FileInputStream(files.file(name))) {
            o.setIntraOpNumThreads(threads);
            s = env.createSession(in.getChannel().map(FileChannel.MapMode.READ_ONLY, 0, in.getChannel().size()), o);
        }
        open.put(name, s); return s;
    }

    private float[] style(String voice) throws IOException { // 50 x 256 numbers for the sound, then 8 x 16 for the pace
        if (!voice.matches("[FM][1-5]")) voice = "F1"; float[] all = styles.get(voice);
        if (all == null) { byte[] b; try (InputStream in = app.getAssets().open("voice/" + voice + ".bin")) { b = Files.read(in); } all = new float[b.length / 4]; ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer().get(all); styles.put(voice, all); }
        return all;
    }
    private OnnxTensor f(float[] a, long... d) throws OrtException { return OnnxTensor.createTensor(env, FloatBuffer.wrap(a), d); }
    private OnnxTensor i(long[] a, long... d) throws OrtException { return OnnxTensor.createTensor(env, LongBuffer.wrap(a), d); }
    private static float[] ones(int n) { float[] a = new float[n]; Arrays.fill(a, 1); return a; }
    private static float[] floats(OrtSession.Result r) { FloatBuffer b = ((OnnxTensor) r.get(0)).getFloatBuffer(); float[] a = new float[b.remaining()]; b.get(a); return a; }

    private float[] english(long[] x, String voice, int steps) throws Exception {
        float[] st = style(voice); int len = x.length;
        try (OnnxTensor ids = i(x, 1, len); OnnxTensor mask = f(ones(len), 1, 1, len); OnnxTensor ttl = f(Arrays.copyOfRange(st, 0, 12800), 1, 50, 256); OnnxTensor dp = f(Arrays.copyOfRange(st, 12800, 12928), 1, 8, 16)) {
            float sec; try (OrtSession.Result r = model("duration_predictor").run(map("text_ids", ids, "style_dp", dp, "text_mask", mask))) { sec = floats(r)[0] / 1.05f; }
            int n = Math.max(1, (int) Math.ceil(sec * RATE / 3072)); float[] z = new float[144 * n]; for (int k = 0; k < z.length; k++) z[k] = (float) dice.nextGaussian();
            try (OrtSession.Result t = model("text_encoder").run(map("text_ids", ids, "style_ttl", ttl, "text_mask", mask)); OnnxTensor lm = f(ones(n), 1, 1, n); OnnxTensor all = f(new float[]{steps}, 1)) {
                for (int k = 0; k < steps; k++) try (OnnxTensor zt = f(z, 1, 144, n); OnnxTensor now = f(new float[]{k}, 1); OrtSession.Result r = model("vector_estimator").run(map("noisy_latent", zt, "text_emb", (OnnxTensor) t.get(0), "style_ttl", ttl, "text_mask", mask, "latent_mask", lm, "total_step", all, "current_step", now))) { z = floats(r); }
            }
            try (OnnxTensor zt = f(z, 1, 144, n); OrtSession.Result r = model("vocoder").run(map("latent", zt))) { float[] w = floats(r); return Arrays.copyOf(w, Math.min(w.length, (int) (sec * RATE))); }
        }
    }
    private float[] chinese(long[] x) throws Exception {
        float[] s; try (OnnxTensor ids = i(x, 1, x.length); OnnxTensor len = i(new long[]{x.length}, 1); OnnxTensor how = f(new float[]{.5f, 1, .333f}, 3); OrtSession.Result r = model("zh").run(map("input", ids, "input_lengths", len, "scales", how))) { s = floats(r); }
        int n = s.length; float[] o = new float[n * 2]; // 22 kHz to 44 kHz, so that every sentence of a book is alike
        for (int k = 0; k < n; k++) { o[k * 2] = s[k]; o[k * 2 + 1] = (s[k] + s[Math.min(n - 1, k + 1)]) * .5625f - (s[Math.max(0, k - 1)] + s[Math.min(n - 1, k + 2)]) * .0625f; }
        return o;
    }
    private static Map<String, OnnxTensor> map(Object... a) { Map<String, OnnxTensor> m = new HashMap<>(); for (int k = 0; k < a.length; k += 2) m.put((String) a[k], (OnnxTensor) a[k + 1]); return m; }

    /** 16-bit sound at 44100 a second, ready for the MP3 step in the page. */
    synchronized byte[] say(JSONArray parts, String voice, int steps) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream(); long from = System.nanoTime(); steps = Math.max(2, Math.min(8, steps));
        for (int p = 0; p < parts.length(); p++) {
            JSONObject o = parts.getJSONObject(p); JSONArray q = o.getJSONArray("ids"); long[] x = new long[q.length()]; for (int k = 0; k < x.length; k++) x[k] = q.getLong(k);
            float[] s = o.getString("l").equals("en") ? english(x, voice, steps) : chinese(x);
            ByteBuffer b = ByteBuffer.allocate(s.length * 2).order(ByteOrder.LITTLE_ENDIAN); for (float v : s) b.putShort((short) (Math.max(-1f, Math.min(1f, v)) * 32767)); out.write(b.array());
        }
        if (out.size() == 0) return new byte[8820];
        measured(out.size() / 2.0 / RATE, (System.nanoTime() - from) / 1e9); return out.toByteArray();
    }
}
