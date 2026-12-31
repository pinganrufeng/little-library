package com.littlelibrary.xiaoshu;

import java.io.*;
import java.net.*;
import java.security.MessageDigest;

/** One big file from the app's own download page: it goes on where it stopped, and is only kept when every byte is right. */
final class Fetch {
    static final String PAGE = "https://github.com/pinganrufeng/little-library/releases/";
    volatile boolean stop;
    void get(String url, long size, String sha, File to, Files.Step step) throws Exception {
        if (!url.startsWith(PAGE)) throw new IOException("url");
        File part = new File(to.getPath() + "." + sha.substring(0, 8) + ".part"); to.getParentFile().mkdirs(); stop = false;
        for (int fails = 0; part.length() < size; ) {
            long had = part.length();
            try { pull(url, size, part, step); if (part.length() < size) throw new EOFException("cut off"); }
            catch (IOException e) { if (stop) throw e; fails = part.length() > had ? 1 : fails + 1; if (fails > 4) throw e; Thread.sleep(1000L << fails); }
        }
        if (part.length() != size || !sum(part).equals(sha)) { part.delete(); throw new IOException("the file arrived damaged"); }
        to.delete(); if (!part.renameTo(to)) throw new IOException("could not save");
    }
    private void pull(String url, long size, File part, Files.Step step) throws IOException {
        long have = part.length(); HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection(); c.setConnectTimeout(20000); c.setReadTimeout(30000); c.setRequestProperty("Accept-Encoding", "identity"); if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
        try {
            int code = c.getResponseCode(); if (code != 200 && code != 206) throw new IOException("site " + code); long from = code == 206 ? have : 0;
            try (InputStream in = c.getInputStream(); OutputStream o = new FileOutputStream(part, code == 206)) { Files.copy(in, o, n -> { if (stop) throw new IOException("stopped"); if (from + n > size) throw new IOException("the file is too long"); step.at(from + n); }); }
        } finally { c.disconnect(); }
    }
    static String sum(File f) throws Exception {
        MessageDigest d = MessageDigest.getInstance("SHA-256"); try (InputStream in = new FileInputStream(f)) { byte[] b = new byte[1 << 16]; int n; while ((n = in.read(b)) > 0) d.update(b, 0, n); }
        StringBuilder h = new StringBuilder(); for (byte b : d.digest()) h.append(String.format("%02x", b)); return h.toString();
    }
}
