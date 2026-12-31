package com.littlelibrary.xiaoshu;

import java.io.*;

/** The natural voices. They are fetched once and stay when the app is updated. */
final class Voice {
    private static final String FROM = Fetch.PAGE + "download/voice-1/";
    private static final class Part { final String name, sha; final long size; Part(String n, long s, String h) { name = n; size = s; sha = h; } }
    private static final Part[] ALL = {
        new Part("duration_predictor", 550661, "0ed11469f24c6e44ab55859d0aff4b878e2ec729af8f09813958b6395a193244"),
        new Part("text_encoder", 7298464, "9e90ef0d7e29d817d751f6b473a6ab29f4ffc97886a515832a505489f3574755"),
        new Part("vector_estimator", 34104125, "c7efe3472044ade2d8341a2bc11f3b8fc96379872f3880b638723484d998c328"),
        new Part("vocoder", 25734571, "0806a1c99c93af86dad1109e2ee74385745b4495971f7b0c23c07a5000ec52c2"),
        new Part("zh", 16614896, "3c8b36f7bfbff8fef62b872cb6488f6e704bc96c86717a7545482ef4975bdeb5"),
    };
    private final File dir; final Fetch fetch = new Fetch();
    Voice(File dir) { this.dir = dir; }
    private static boolean of(Part p, String lang) { return p.name.equals("zh") == lang.equals("zh"); }
    File file(String name) { return new File(dir, name + ".onnx"); }
    boolean have(String lang) { for (Part p : ALL) if (of(p, lang) && file(p.name).length() != p.size) return false; return true; }
    void get(String lang, Files.Step step) throws Exception {
        long done = 0; for (Part p : ALL) if (of(p, lang)) { long from = done; if (file(p.name).length() != p.size) fetch.get(FROM + p.name + ".onnx", p.size, p.sha, file(p.name), n -> step.at(from + n)); done += p.size; step.at(done); }
    }
}
