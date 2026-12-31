import './g2p.js';
import { Mp3Encoder } from './lamejs.js';
const { pieces } = self.g2p(async f => (await fetch('/res/' + f)).text());
// the quiet at both ends of a sentence is cut down, so that sentences follow each other the way a person speaks
function tidy(f) { const R = 44100, q = 441, loud = i => { let m = 0; for (let k = i; k < Math.min(f.length, i + q); k++) m = Math.max(m, Math.abs(f[k])); return m > 393; }; let a = 0, b = f.length; while (a + q < b && !loud(a)) a += q; while (b - q > a && !loud(b - q)) b -= q; if (b - a < q * 2) return f; return f.subarray(Math.max(0, a - R * .04 | 0), Math.min(f.length, b + R * .26 | 0)); }
function mp3(pcm) { pcm = tidy(pcm); const enc = new Mp3Encoder(1, 44100, 64), out = []; for (let i = 0; i < pcm.length; i += 1152) { const b = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (b.length) out.push(new Uint8Array(b)); } const b = enc.flush(); if (b.length) out.push(new Uint8Array(b)); const all = new Uint8Array(out.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of out) { all.set(x, o); o += x.length; } return all.buffer; }
self.onmessage = async ({ data: m }) => { try { const value = m.pcm ? mp3(new Int16Array(await (await fetch(m.pcm)).arrayBuffer())) : await pieces(m.text, m.voice); postMessage({ id: m.id, value }); } catch (e) { postMessage({ id: m.id, error: String(e?.message || e).slice(0, 200) }); } };
