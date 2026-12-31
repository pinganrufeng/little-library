// The voices: text in, sound out. Runs on this computer only.
// English is Supertonic 2, Chinese is a Piper voice. Both come with the app.
const fs = require('fs'), path = require('path'), RES = path.join(__dirname, 'res');
const { pieces } = require('./g2p')(f => fs.readFileSync(path.join(RES, f), 'utf8'));
let ort, kind, threads; const open = {}, styles = {};
const own = f => path.join(RES, 'voice', f).replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
async function load(n, want) {
  threads = n;
  if (want !== 'wasm') try { ort = require('onnxruntime-node'); kind = 'fast'; await model('text_encoder'); return kind; } catch (e) { console.error('fast engine:', e.message); }
  ort = require('onnxruntime-web'); // slower, but needs nothing from Windows
  ort.env.wasm.numThreads = threads; kind = 'plain'; await model('text_encoder'); return kind;
}
const model = f => open[f] ??= ort.InferenceSession.create(kind === 'fast' ? own(f + '.onnx') : fs.readFileSync(own(f + '.onnx')), kind === 'fast' ? { intraOpNumThreads: threads, graphOptimizationLevel: 'all' } : { executionProviders: ['wasm'] }).catch(e => { delete open[f]; throw e; });
const F = (a, d) => new ort.Tensor('float32', a instanceof Float32Array ? a : Float32Array.from(a), d), I = a => new ort.Tensor('int64', BigInt64Array.from(a.map(BigInt)), [1, a.length]);
function style(v) {
  if (!/^[FM][1-5]$/.test(v)) v = 'F1';
  if (!styles[v]) { const b = fs.readFileSync(own(v + '.bin')), f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); styles[v] = { ttl: F(f.slice(0, 12800), [1, 50, 256]), dp: F(f.slice(12800), [1, 8, 16]) }; }
  return styles[v];
}
async function english(x, voice, steps) {
  const s = style(voice), ids = I(x), mask = F(new Float32Array(x.length).fill(1), [1, 1, x.length]);
  const long = (await (await model('duration_predictor')).run({ text_ids: ids, style_dp: s.dp, text_mask: mask })).duration.data[0] / 1.05;
  const text = (await (await model('text_encoder')).run({ text_ids: ids, style_ttl: s.ttl, text_mask: mask })).text_emb;
  const n = Math.max(1, Math.ceil(long * 44100 / 3072)), lm = F(new Float32Array(n).fill(1), [1, 1, n]);
  let z = F(Float32Array.from({ length: 144 * n }, () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())), [1, 144, n]);
  for (let i = 0; i < steps; i++) z = (await (await model('vector_estimator')).run({ noisy_latent: z, text_emb: text, style_ttl: s.ttl, text_mask: mask, latent_mask: lm, total_step: F([steps], [1]), current_step: F([i], [1]) })).denoised_latent;
  return (await (await model('vocoder')).run({ latent: z })).wav_tts.data.slice(0, long * 44100 | 0);
}
const chinese = async x => Object.values(await (await model('zh')).run({ input: I(x), input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(x.length)), [1]), scales: F([.5, 1, .333], [3]) }))[0].data;
// 22 kHz to 44 kHz, so that every sentence of a book is alike
const twice = f => { const o = new Float32Array(f.length * 2), v = i => f[i < 0 ? 0 : i >= f.length ? f.length - 1 : i]; for (let i = 0; i < f.length; i++) { o[i * 2] = f[i]; o[i * 2 + 1] = (v(i) + v(i + 1)) * .5625 - (v(i - 1) + v(i + 2)) * .0625; } return o; };
async function say(text, voice, steps = 5) { // sound at 44100 a second
  const parts = []; for (const p of await pieces(text)) parts.push(p.l === 'en' ? await english(p.ids, voice, steps) : twice(await chinese(p.ids)));
  if (!parts.length) return new Float32Array(4410); if (parts.length === 1) return parts[0];
  const all = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  return all;
}
module.exports = { load, say, get kind() { return kind; } };
