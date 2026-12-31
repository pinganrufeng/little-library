// 小书 Little Library: window, files and the voice. Nothing leaves this computer
// except what the person asks for: updates and free copies of papers.
const { app, BrowserWindow, ipcMain, dialog, protocol, shell, utilityProcess, net, powerSaveBlocker, session } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { Readable } = require('stream');

protocol.registerSchemesAsPrivileged([{ scheme: 'lib', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (process.env.LIB_DATA) app.setPath('userData', process.env.LIB_DATA);
if (!app.requestSingleInstanceLock()) app.exit();

const root = (...p) => path.join(app.getPath('userData'), ...p);
const cacheDir = () => root('voice-cache');
const safe = id => String(id).replace(/[^\w-]/g, '');
const shelf = id => { const d = root('books', safe(id)); fs.mkdirSync(d, { recursive: true }); return d; };
let win, blocker = null;
const tell = (name, data) => win && !win.isDestroyed() && win.webContents.send('event', name, data);

/* ---------- pages, books and audio for the window ---------- */
const MIME = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', wasm: 'application/wasm', pdf: 'application/pdf', mp3: 'audio/mpeg', m4a: 'audio/mp4', m4b: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', bcmap: 'application/octet-stream' };
const allowed = new Set(); // audio files the person picked
function serve(file, req) {
  let st; try { st = fs.statSync(file); } catch { return new Response('missing', { status: 404 }); }
  const type = MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream';
  const m = /bytes=(\d+)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return new Response(Readable.toWeb(fs.createReadStream(file)), { headers: { 'content-type': type, 'content-length': String(st.size), 'accept-ranges': 'bytes' } });
  const a = +m[1], b = m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
  if (a > b) return new Response('', { status: 416, headers: { 'content-range': `bytes */${st.size}` } });
  return new Response(Readable.toWeb(fs.createReadStream(file, { start: a, end: b })), { status: 206, headers: { 'content-type': type, 'content-length': String(b - a + 1), 'content-range': `bytes ${a}-${b}/${st.size}`, 'accept-ranges': 'bytes' } });
}
function route(req) {
  const u = new URL(req.url), p = decodeURIComponent(u.pathname).slice(1);
  if (u.host !== 'app') return new Response('', { status: 404 });
  if (p.startsWith('book/')) { const o = original(p.slice(5)); return o ? serve(o, req) : new Response('', { status: 404 }); }
  if (p.startsWith('audio/')) return allowed.has(p.slice(6)) ? serve(p.slice(6), req) : new Response('', { status: 403 });
  {
    const base = p.startsWith('pdfjs/') ? path.join(__dirname, 'node_modules', 'pdfjs-dist') : p.startsWith('jszip/') ? path.join(__dirname, 'node_modules', 'jszip', 'dist') : path.join(__dirname, 'ui');
    const f = path.normalize(path.join(base, p.replace(/^(pdfjs|jszip)\//, '')));
    return f.startsWith(base + path.sep) ? serve(f, req) : new Response('', { status: 403 });
  }
}
const original = id => { const d = shelf(id), f = fs.readdirSync(d).find(x => x.startsWith('original.')); return f && path.join(d, f); };

/* ---------- saved things ---------- */
const stateFile = () => root('library.json');
function readState() {
  for (const f of [stateFile(), ...backups().reverse()]) try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
  return null;
}
const backups = () => { try { return fs.readdirSync(root('backups')).filter(x => x.endsWith('.json')).sort().map(x => root('backups', x)); } catch { return []; } };
function writeState(s) {
  const text = JSON.stringify(s), tmp = stateFile() + '.tmp';
  fs.writeFileSync(tmp, text); fs.renameSync(tmp, stateFile());
  const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
  fs.mkdirSync(root('backups'), { recursive: true });
  fs.writeFileSync(root('backups', day + '.json'), text);
  for (const f of backups().slice(0, -14)) fs.unlinkSync(f);
}

/* ---------- the voice ---------- */
let kid = null, ready = null, seq = 0, busy = false; const waiting = new Map(); let queue = [];
function startVoice() {
  if (ready) return ready;
  ready = new Promise((ok, no) => {
    kid = utilityProcess.fork(path.join(__dirname, 'voice.js'), [], { stdio: 'pipe', env: { ...process.env, LIB_ENGINE: process.env.LIB_ENGINE || '' } });
    let log = ''; kid.stderr?.on('data', d => { log = (log + d).slice(-2000); });
    kid.on('message', m => {
      if (m.ready) return ok(m);
      if (m.failed) { ready = null; return no(new Error(m.failed)); }
      const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); m.error ? w.no(new Error(m.error)) : w.ok(m);
    });
    kid.on('exit', () => { try { fs.writeFileSync(root('voice-log.txt'), log); } catch {} for (const w of waiting.values()) w.no(new Error('voice stopped')); waiting.clear(); ready = null; kid = null; no(new Error('voice stopped')); });
    kid.postMessage({ load: true });
  });
  return ready;
}
const askKid = msg => new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no }); kid.postMessage({ id, ...msg }); });
const keyOf = (text, voice) => path.join(cacheDir(), crypto.createHash('sha1').update(voice + '|3|' + text).digest('hex') + '.mp3');
async function pump() {
  if (busy) return; busy = true;
  while (queue.length) {
    const j = queue.sort((a, b) => a.rank - b.rank).shift();
    try {
      const f = keyOf(j.text, j.voice);
      if (!fs.existsSync(f)) {
        await startVoice(); fs.mkdirSync(cacheDir(), { recursive: true });
        const r = await askKid({ text: j.text, voice: j.voice, steps });
        fs.writeFileSync(f + '.tmp', r.mp3); fs.renameSync(f + '.tmp', f);
        last.push([r.seconds, r.ms / 1000]); if (last.length > 8) last.shift(); if (++made > 12 && steps > 3 && rateNow() < 1.6) { steps = 3; last.length = 0; }
      }
      j.ok(f);
    } catch (e) { j.no(e); }
  }
  busy = false;
}
// old speech goes first when it has grown past 1.5 GB; it can always be made again
function trim() { try { let all = fs.readdirSync(cacheDir()).map(f => { const p = path.join(cacheDir(), f), s = fs.statSync(p); return [p, s.size, s.mtimeMs]; }), n = all.reduce((a, x) => a + x[1], 0); all.sort((a, b) => a[2] - b[2]); while (n > 1.5e9) { const [p, s] = all.shift(); fs.unlinkSync(p); n -= s; } } catch {} }
let steps = 5, made = 0; // fewer passes over each sentence on a slow computer
const last = [], rateNow = () => { const w = last.reduce((a, x) => a + x[1], 0); return w ? last.reduce((a, x) => a + x[0], 0) / w : 0; };
const speak = (text, voice, rank, tag) => new Promise((ok, no) => { queue.push({ text, voice, rank, tag, ok, no }); pump(); });
const drop = tag => { const gone = queue.filter(j => j.tag === tag); queue = queue.filter(j => j.tag !== tag); gone.forEach(j => j.no(new Error('dropped'))); };

let making = null;

/* ---------- daily reminders: Windows opens the app at the time, and the app rings ---------- */
const { execFile, spawn } = require('child_process'); let bells = [], clock = null, rang = 0, waitingRing = process.argv.includes('--remind'), pageReady = false;
const ringBell = () => { if (!win || !pageReady) { waitingRing = true; return; } if (Date.now() - rang < 70000) return; rang = Date.now(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); win.flashFrame(true); tell('remind', 'ring'); };
const run = (...a) => new Promise((ok, no) => execFile('schtasks.exe', a, { windowsHide: true }, e => e ? no(e) : ok()));
const xml = s => String(s).replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
async function setBells(times) {
  bells = times.filter(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)); clearInterval(clock);
  const byClock = () => { clock = setInterval(() => { const d = new Date(), t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); if (bells.includes(t)) ringBell(); }, 15000); };
  if (process.platform !== 'win32' || !app.isPackaged) { byClock(); return 'open'; }
  const task = 'Little Library reminder';
  try {
    if (!bells.length) { await run('/delete', '/tn', task, '/f').catch(() => {}); return 'ok'; }
    const f = root('reminder.xml'), d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
    fs.writeFileSync(f, '\ufeff' + `<?xml version="1.0" encoding="UTF-16"?>\r\n<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task"><Triggers>${bells.map(t => `<CalendarTrigger><StartBoundary>${day}T${t}:00</StartBoundary><Enabled>true</Enabled><ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay></CalendarTrigger>`).join('')}</Triggers><Settings><MultipleInstancesPolicy>Parallel</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><ExecutionTimeLimit>PT0S</ExecutionTimeLimit></Settings><Actions><Exec><Command>${xml(process.execPath)}</Command><Arguments>--remind</Arguments></Exec></Actions></Task>`, 'utf16le');
    await run('/create', '/tn', task, '/xml', f, '/f'); byClock(); return 'ok';
  } catch { byClock(); return 'open'; }
}

/* ---------- updates: only when the person asks ---------- */
const PAGE = process.env.LIB_PAGE || 'https://github.com/pinganrufeng/little-library/releases/';
const news = async () => { const r = await net.fetch(PAGE + 'latest/download/latest.json', { cache: 'no-store' }); if (!r.ok) throw new Error('site ' + r.status); return r.json(); };

/* ---------- what the window may ask for ---------- */
const BOOKS = ['epub', 'pdf', 'txt', 'md', 'html', 'htm', 'xhtml', 'docx'], SOUNDS = ['mp3', 'm4a', 'm4b', 'aac', 'ogg', 'opus', 'wav', 'flac'];
const pick = async o => { const r = await dialog.showOpenDialog(win, o); return r.canceled ? null : r.filePaths; };
const keep = (id, name, data) => {
  const ext = path.extname(name).slice(1).toLowerCase(), d = shelf(id);
  if (!BOOKS.includes(ext)) throw new Error('type');
  for (const f of fs.readdirSync(d)) if (f.startsWith('original.') || f === 'text.json') fs.unlinkSync(path.join(d, f));
  fs.writeFileSync(path.join(d, 'original.' + ext), data);
  return { name: path.basename(name), ext };
};
const api = {
  start: () => ({ state: readState(), version: app.getVersion() }),
  save: s => { writeState(s); return true; },
  pickBook: async id => { const f = await pick({ properties: ['openFile'], filters: [{ name: 'Books', extensions: BOOKS }] }); return f && keep(id, f[0], fs.readFileSync(f[0])); },
  giveBook: (id, name, b64) => keep(id, name, Buffer.from(String(b64), 'base64')),
  dropBook: (id, name, data) => keep(id, name, Buffer.from(data)),
  free: async (id, url) => {
    if (!/^https:\/\//.test(url)) throw new Error('url');
    const r = await net.fetch(url); if (!r.ok) throw new Error('site ' + r.status);
    const b = Buffer.from(await r.arrayBuffer()), head = b.subarray(0, 4).toString('latin1');
    const ext = head === '%PDF' ? 'pdf' : head.startsWith('PK') ? 'epub' : null;
    if (!ext) throw new Error('not a book file');
    return keep(id, 'free-copy.' + ext, b);
  },
  readText: id => { try { return JSON.parse(fs.readFileSync(path.join(shelf(id), 'text.json'), 'utf8')); } catch { return null; } },
  writeText: (id, o) => { fs.writeFileSync(path.join(shelf(id), 'text.json'), JSON.stringify(o)); return true; },
  removeBook: id => { fs.rmSync(path.join(root('books'), safe(id)), { recursive: true, force: true }); return true; },
  pickAudio: async () => { const f = await pick({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'Audio', extensions: SOUNDS }] }); return f && f.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(x => ({ path: x, name: path.basename(x, path.extname(x)) })); },
  allowAudio: list => { for (const f of list) if (SOUNDS.includes(path.extname(f).slice(1).toLowerCase())) allowed.add(f); return list.map(f => fs.existsSync(f)); },
  voiceInfo: () => ({ rate: rateNow() }),
  say: async (text, voice, rank, tag) => fs.readFileSync(await speak(text, voice, rank, tag)),
  hush: tag => { if (tag === 'make') making = null; drop(tag); return true; },
  shelves: () => { try { return fs.readdirSync(root('books')).filter(id => original(id)); } catch { return []; } },
  makeAudio: async (job) => { // sentences of one chapter into one MP3
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('music'), job.name.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 90) + '.mp3'), filters: [{ name: 'MP3', extensions: ['mp3'] }] });
    if (r.canceled) return null;
    const me = making = {}, tmp = r.filePath + '.part', out = fs.openSync(tmp, 'w');
    try {
      for (let i = 0; i < job.list.length; i++) { if (making !== me) throw new Error('dropped'); fs.writeSync(out, fs.readFileSync(await speak(job.list[i], job.voice, 1000 + i, 'make'))); tell('make', { done: i + 1, all: job.list.length }); }
      fs.closeSync(out); fs.renameSync(tmp, r.filePath);
    } catch (e) { try { fs.closeSync(out); fs.unlinkSync(tmp); } catch {} if (e.message === 'dropped') return null; throw e; }
    return r.filePath;
  },
  awake: on => { if (on && blocker === null) blocker = powerSaveBlocker.start('prevent-app-suspension'); if (!on && blocker !== null) { powerSaveBlocker.stop(blocker); blocker = null; } return true; },
  cache: () => { let n = 0; try { for (const f of fs.readdirSync(cacheDir())) n += fs.statSync(path.join(cacheDir(), f)).size; } catch {} return n; },
  clearCache: () => { fs.rmSync(cacheDir(), { recursive: true, force: true }); return true; },
  savePdf: async (html, name) => {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled) return null;
    const f = root('print.html'), w = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
    try { fs.writeFileSync(f, html); await w.loadFile(f); fs.writeFileSync(r.filePath, await w.webContents.printToPDF({ pageSize: 'A5', printBackground: true, displayHeaderFooter: true, headerTemplate: '<i></i>', footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#777"><span class="pageNumber"></span></div>', margins: { top: .6, bottom: .7, left: .6, right: .6 } })); }
    finally { w.destroy(); fs.rmSync(f, { force: true }); }
    return r.filePath;
  },
  exportAll: async s => { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'little-library-backup.json') }); if (r.canceled) return null; fs.writeFileSync(r.filePath, JSON.stringify(s, null, 1)); return r.filePath; },
  importAll: async () => { const f = await pick({ properties: ['openFile'], filters: [{ name: 'Backup', extensions: ['json'] }] }); if (!f) return null; const s = JSON.parse(fs.readFileSync(f[0], 'utf8')); if (s.app !== 'little-library') throw new Error('not a backup'); return s; },
  reminders: times => setBells(times), ready: () => { pageReady = true; if (waitingRing) { waitingRing = false; setTimeout(ringBell, 600); } return true; },
  checkUpdate: news,
  getUpdate: async () => { // fetch the setup file, check every byte, start it and close
    const u = (await news()).windows; if (!u.url.startsWith(PAGE)) throw new Error('url'); const f = root('update', 'Little-Library-Setup.exe'), part = f + '.part'; fs.mkdirSync(root('update'), { recursive: true });
    const r = await net.fetch(u.url); if (!r.ok) throw new Error('site ' + r.status); const sum = crypto.createHash('sha256'), out = fs.createWriteStream(part); let n = 0, at = 0;
    try { for await (const b of Readable.fromWeb(r.body)) { n += b.length; if (n > u.size) throw new Error('the file is too long'); sum.update(b); if (!out.write(b)) await new Promise(ok => out.once('drain', ok)); if (Date.now() - at > 300) { at = Date.now(); tell('update', n); } } } finally { await new Promise(ok => out.end(ok)); }
    if (n !== u.size || sum.digest('hex') !== u.sha256) { fs.unlinkSync(part); throw new Error('the file arrived damaged'); }
    fs.renameSync(part, f); if (process.platform !== 'win32') return f;
    await new Promise((ok, no) => { const p = spawn(f, [], { detached: true, stdio: 'ignore' }); p.once('spawn', () => { p.unref(); ok(); }); p.once('error', no); }); setTimeout(() => app.quit(), 800); return true;
  },
  link: u => { if (/^https:\/\//.test(u)) shell.openExternal(u); return true; },
  show: f => { shell.showItemInFolder(f); return true; }
};
ipcMain.handle('ask', async (e, name, ...a) => {
  if (e.sender !== win?.webContents || !Object.hasOwn(api, name)) throw new Error('no');
  try { return { ok: await api[name](...a) }; } catch (x) { return { error: String(x.message || x) }; }
});

app.whenReady().then(() => {
  setTimeout(trim, 20000); fs.rm(root('update'), { recursive: true, force: true }, () => {}); fs.rm(root('voice'), { recursive: true, force: true }, () => {}); // the old voice file of 1.0 and 1.1
  session.defaultSession.setSpellCheckerEnabled(false); session.defaultSession.setSpellCheckerLanguages([]); // no word lists from the internet
  protocol.handle('lib', route);
  win = new BrowserWindow({ width: 1240, height: 860, minWidth: 420, minHeight: 600, show: false, autoHideMenuBar: true, backgroundColor: '#12062a', title: '小书 Little Library', icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: { autoplayPolicy: 'no-user-gesture-required', preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, spellcheck: false } });
  win.removeMenu(); win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { api.link(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadURL('lib://app/index.html');
});
app.on('second-instance', (_, argv) => { if (argv.includes('--remind')) return ringBell(); if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { kid?.kill(); app.quit(); });
