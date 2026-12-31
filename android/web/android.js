// On the phone: gives the pages the same `host` that the computer version has.
{
  const waiting = new Map(); let seq = 0; const N = (name, ...a) => new Promise((ok, no) => { waiting.set(++seq, [ok, no]); Native.ask(seq, name, JSON.stringify(a)); });
  window.hostDone = (n, v, e) => { const w = waiting.get(n); waiting.delete(n); if (w) e ? w[1](new Error(e)) : w[0](v); };
  const hear = []; window.hostEvent = (n, d) => hear.forEach(f => f(n, d));
  // text to sound symbols, and sound to MP3, away from the screen's own thread
  const worker = new Worker('speech-worker.js', { type: 'module' }), jobs = new Map(); let wid = 0;
  worker.onmessage = ({ data: m }) => { const j = jobs.get(m.id); jobs.delete(m.id); if (j) m.error ? j[1](new Error(m.error)) : j[0](m.value); };
  worker.onerror = e => { for (const j of jobs.values()) j[1](new Error(e.message || 'voice')); jobs.clear(); };
  const W = m => new Promise((ok, no) => { jobs.set(++wid, [ok, no]); worker.postMessage({ id: wid, ...m }); });
  const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  let queue = [], busy = false, making = null; const last = [], rate = () => { const w = last.reduce((a, x) => a + x[1], 0); return w ? last.reduce((a, x) => a + x[0], 0) / w : 0; };
  let steps = +localStorage.steps || 5, made = 0; // fewer passes over each sentence on a slow phone
  const symbols = j => j.parts ??= W({ text: j.text, voice: j.voice }); // text to sound symbols, one sentence early
  // the model makes one sentence while the one before it is being packed as MP3
  async function pump() {
    if (busy) return; busy = true; const packing = new Set();
    while (queue.length) {
      const j = queue.sort((a, b) => a.rank - b.rank).shift();
      try {
        const key = await hash(j.voice + '|3|' + j.text), r = await fetch('/cache/' + key); if (r.ok) { j.ok([key, await r.arrayBuffer()]); continue; }
        const parts = await symbols(j), n = queue[0]; if (n) symbols(n).catch(() => {}); const t = performance.now(); await N('synth', key, parts, j.voice, steps); const work = (performance.now() - t) / 1000;
        const pack = (async () => { const mp3 = await W({ pcm: '/pcm/' + key }); await N('store', key, b64(new Uint8Array(mp3))); last.push([mp3.byteLength / 8000, work]); if (last.length > 8) last.shift(); if (++made > 12 && steps > 3 && rate() < 1.6) { steps = 3; localStorage.steps = 3; last.length = 0; } return [key, mp3]; })(); pack.then(j.ok, j.no); packing.add(pack); pack.catch(() => {}).finally(() => packing.delete(pack)); if (packing.size > 2) await Promise.race(packing).catch(() => {});
      } catch (e) { j.no(e); }
    }
    busy = false;
  }
  const speak = (text, voice, rank, tag) => new Promise((ok, no) => { queue.push({ text, voice, rank, tag, ok, no }); pump(); });
  const api = {
    save: s => { const d = new Date(); return N('save', JSON.stringify(s), [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-')); },
    readText: async id => { const s = await N('readText', id); return s && JSON.parse(s); }, writeText: (id, o) => N('writeText', id, JSON.stringify(o)),
    pickAudio: async () => (await N('pickAudio'))?.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    voiceInfo: async () => ({ ...await N('voiceInfo'), rate: rate() }),
    say: async (...a) => (await speak(...a))[1],
    hush: async tag => { if (tag === 'make') making = null; const gone = queue.filter(j => j.tag === tag); queue = queue.filter(j => j.tag !== tag); gone.forEach(j => j.no(new Error('dropped'))); },
    makeAudio: async job => { const keys = [], me = making = {}; try { for (const [i, x] of job.list.entries()) { if (making !== me) return null; keys.push((await speak(x, job.voice, 1000 + i, 'make'))[0]); window.hostEvent('make', { done: i + 1, all: job.list.length }); } } catch (e) { if (e.message === 'dropped') return null; throw e; } return N('saveAudio', job.name.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 90), keys); },
    exportAll: s => N('exportAll', JSON.stringify(s, null, 1)), show: async () => {}
  };
  window.host = { phone: true, at: { book: '/book/', audio: '/audio/' }, ask: (name, ...a) => api[name] ? api[name](...a) : N(name, ...a), on: f => hear.push(f) };
  // WebView has no plain voice of its own: use the phone's
  window.SpeechSynthesisUtterance ??= class { constructor(t) { this.text = t; } };
  if (!window.speechSynthesis) window.speechSynthesis = { speak: u => N('plain', u.text, u.lang, u.rate || 1).then(done => done && u.onend?.(), e => u.onerror?.(e)), cancel: () => N('hushPlain') };
}
