// A separate process, so that making sound never freezes the window.
const os = require('os'), engine = require('./engine');
// the quiet at both ends of a sentence is cut down, so that sentences follow each other the way a person speaks
function tidy(f) { const R = 44100, q = 441, loud = i => { let m = 0; for (let k = i; k < Math.min(f.length, i + q); k++) m = Math.max(m, Math.abs(f[k])); return m > .012; }; let a = 0, b = f.length; while (a + q < b && !loud(a)) a += q; while (b - q > a && !loud(b - q)) b -= q; if (b - a < q * 2) return f; return f.subarray(Math.max(0, a - R * .04 | 0), Math.min(f.length, b + R * .26 | 0)); }
async function mp3(f) {
  const { Mp3Encoder } = await import('@breezystack/lamejs'), enc = new Mp3Encoder(1, 44100, 64), n = f.length, pcm = new Int16Array(n), out = [];
  for (let i = 0; i < n; i++) pcm[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
  for (let i = 0; i < n; i += 1152) { const b = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (b.length) out.push(Buffer.from(b)); }
  const b = enc.flush(); if (b.length) out.push(Buffer.from(b));
  return Buffer.concat(out);
}
process.parentPort.on('message', async ({ data: m }) => {
  if (m.load) { // leave one or two cores free for everything else
    const cores = Math.max(1, Math.min(6, Math.floor(os.cpus().length / 2) || 1));
    try { process.parentPort.postMessage({ ready: true, kind: await engine.load(cores, process.env.LIB_ENGINE) }); }
    catch (e) { process.parentPort.postMessage({ failed: String(e.message).slice(0, 300) }); }
    return;
  }
  const t = Date.now();
  try { const f = tidy(await engine.say(m.text, m.voice, m.steps)); process.parentPort.postMessage({ id: m.id, mp3: await mp3(f), seconds: f.length / 44100, ms: Date.now() - t }); }
  catch (e) { process.parentPort.postMessage({ id: m.id, error: String(e.message).slice(0, 300) }); }
});
