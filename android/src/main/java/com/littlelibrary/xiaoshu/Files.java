package com.littlelibrary.xiaoshu;

import java.io.*;
import java.nio.charset.StandardCharsets;

final class Files {
    interface Step { void at(long have) throws IOException; }
    static void copy(InputStream in, OutputStream out, Step step) throws IOException {
        byte[] b = new byte[1 << 16]; int n; long all = 0;
        while ((n = in.read(b)) > 0) { out.write(b, 0, n); all += n; if (step != null) step.at(all); }
    }
    static byte[] read(InputStream in) throws IOException { ByteArrayOutputStream o = new ByteArrayOutputStream(); copy(in, o, null); return o.toByteArray(); }
    static byte[] read(File f) throws IOException { try (InputStream in = new FileInputStream(f)) { return read(in); } }
    static String text(File f) throws IOException { return new String(read(f), StandardCharsets.UTF_8); }
    /** All of it or none of it: a flat battery never leaves half a journal. */
    static void write(File f, byte[] b) throws IOException {
        f.getParentFile().mkdirs(); File t = new File(f.getPath() + ".tmp");
        try (FileOutputStream o = new FileOutputStream(t)) { o.write(b); o.getFD().sync(); }
        if (!t.renameTo(f)) throw new IOException("could not save");
    }
    static void remove(File f) { File[] k = f.listFiles(); if (k != null) for (File x : k) remove(x); f.delete(); }
    static long size(File f) { File[] k = f.listFiles(); if (k == null) return f.length(); long n = 0; for (File x : k) n += size(x); return n; }
    private Files() {}
}
