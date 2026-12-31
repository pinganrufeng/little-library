{
const $ = s => document.querySelector(s), E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ask = (...a) => host.ask(...a), now = () => window.__now ? new Date(window.__now) : new Date();
const fresh = () => ({ app: 'little-library', v: 2, lang: '', theme: 'dark', look: 'shelf', kinds: {}, voice: { en: 'F1', zh: 'zh' }, own: false, speed: 1, fs: 19, books: {}, papers: {}, journal: [], cards: [], log: {}, extra: [], gone: {} });
let S = fresh(), view = { v: 'home' }, back = [];
const L = () => S.lang === 'zh' ? 1 : 0, t = (en, zh) => L() ? zh : en, two = a => a?.[L()] ?? a?.[0] ?? '';

/* ---------- small helpers ---------- */
const iso = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(now()), longDay = s => day(s).toLocaleDateString(L() ? 'zh-CN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const monthName = (ym, s) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(L() ? 'zh-CN' : 'en-GB', { month: s ? 'short' : 'long', ...(s || y === now().getFullYear() ? {} : { year: 'numeric' }) }); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let saving; const save = () => { clearTimeout(saving); saving = setTimeout(flush, 250); }, flush = () => { clearTimeout(saving); stamp(); return ask('save', S).catch(e => toast(t('Could not save: ', '没保存成功：') + e.message)); };
// every book, entry and question remembers when it last changed, so that two devices can be joined
const LISTS = { journal: 'j', cards: 'c', extra: 'id' }, full = o => o && Object.values(o).flat().some(x => String(x).trim()) ? o : 0, bare = ({ u, file, audio, at, pos, proof, f, ...o }) => JSON.stringify([o, full(proof), full(f)]), BLANK = '[{"page":0},0,0]'; let seen = null;
const parts = () => { const m = new Map(); for (const k of ['books', 'papers']) for (const id in S[k]) m.set(k + id, S[k][id]); for (const k in LISTS) for (const o of S[k]) m.set(k + o[LISTS[k]], o); return m; };
function stamp() { const m = parts(), n = Date.now(), next = new Map(); for (const [k, o] of m) { const b = bare(o); if (seen && seen.get(k) !== b && !(b === BLANK && !seen.has(k))) o.u = n; next.set(k, b); } if (seen) for (const k of seen.keys()) if (!m.has(k)) (S.gone ??= {})[k] = n; for (const k of m.keys()) if (S.gone) delete S.gone[k]; seen = next; }
function join(O) { // O: the other device's data. The newest version of each thing wins, and nothing is lost.
  migrate(O); const later = (a, b) => (b.u || 0) > (a.u || 0); S.gone ??= {}; let n = 0;
  for (const k in LISTS) { const id = LISTS[k], mine = new Map(S[k].map(o => [o[id], o])); for (const o of O[k] || []) { const m = mine.get(o[id]); if (m ? later(m, o) : (S.gone[k + o[id]] || 0) <= (o.u || 0)) { mine.set(o[id], o); n++; } } S[k] = [...mine.values()].filter(o => !((O.gone?.[k + o[id]] || 0) > (o.u || 0))); }
  S.journal.sort((a, b) => a.ts < b.ts ? -1 : 1);
  for (const k of ['books', 'papers']) for (const id in O[k] || {}) { const a = S[k][id], b = O[k][id]; if (a && !later(a, b)) continue; const same = a?.file?.name === b.file?.name && a?.file; const fill = (x, y) => full(x) && full(y) ? Object.fromEntries(Object.keys({ ...y, ...x }).map(k => [k, Array.isArray(x[k]) ? x[k].map((v, n) => v || y[k]?.[n] || '') : x[k] || y[k]])) : full(x) || full(y) || undefined; S[k][id] = { ...b, proof: fill(b.proof, a?.proof), f: fill(b.f, a?.f), file: a?.file, audio: a?.audio, at: a?.at, pos: same ? b.pos : a?.pos, ch: same || !a?.file ? b.ch : a.ch }; for (const x of ['file', 'audio', 'at', 'pos', 'ch', 'proof', 'f']) if (S[k][id][x] === undefined) delete S[k][id][x]; n++; } // files stay with their device
  for (const d in O.log || {}) { const a = S.log[d] ??= { p: {}, from: {}, min: 0 }, b = O.log[d]; a.min = Math.max(a.min, b.min); for (const id in b.p) { a.p[id] = Math.max(a.p[id] || 0, b.p[id]); a.from[id] = Math.min(a.from[id] ?? Infinity, b.from[id] ?? 0); } }
  for (const k in O.gone || {}) S.gone[k] = Math.max(S.gone[k] || 0, O.gone[k]);
  S.kinds = { ...O.kinds, ...S.kinds }; seen = null; stamp(); return n;
}
let toasting; const toast = m => { const x = $('#toast'); x.textContent = m; x.hidden = false; clearTimeout(toasting); toasting = setTimeout(() => x.hidden = true, 4200); };
const busy = m => { $('#busy').hidden = !m; $('#busy p').textContent = m || ''; };
const words = s => (s.match(/[\u3400-\u9fff]/g) || []).length + (s.replace(/[\u3400-\u9fff]/g, ' ').match(/[\p{L}\p{N}’'-]+/gu) || []).length;
const I = { menu: 'M4 6.500h16M4 12h16M4 17.500h16', dots: 'M5 12h.01M12 12h.01M19 12h.01', list: 'M8.500 6.500H20M8.500 12H20M8.500 17.500H20M4 6.500h.01M4 12h.01M4 17.500h.01', shelf: 'M5 4h4v16H5zM9 7h4v13H9zM14.500 5.500l3.700-.9L21.500 19l-3.700.9z', note: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7zM7 3v18M10.500 8h5M10.500 12h3.500M4.500 7.500H7M4.500 12H7M4.500 16.500H7', back: 'M15 5l-7 7 7 7', play: 'M8 5v14l11-7z', pause: 'M8 5h2.500v14H8zM14 5h2.500v14H14z', prev: 'M17 6l-8 6 8 6zM6 6v12', next: 'M7 6l8 6-8 6zM18 6v12', book: 'M12 6.500C10 5 7 4.500 3.500 4.800v13.400c3.500-.3 6.500.2 8.500 1.800 2-1.600 5-2.100 8.500-1.800V4.800C17 4.500 14 5 12 6.500zM12 6.500V20', pen: 'M4 20l1-4.500L16.500 4 20 7.500 8.500 19zM14 6.500l3.500 3.500', brain: 'M9 18h6M10 21h4M8.500 15C6.500 13.800 5 11.800 5 9.300A7 7 0 0 1 19 9.300c0 2.500-1.500 4.500-3.500 5.700v3h-7z', paper: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', year: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100', tick: 'M5 12.500l4.500 4.500L19 7.500', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', ear: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3.500v6H5.500A1.500 1.500 0 0 1 4 18.500zM20 14h-3.500v6h2a1.500 1.500 0 0 0 1.500-1.500z', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', moon: 'M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10z', file: 'M12 16V5M7 9.500L12 5l5 4.500M5 19h14', link: 'M9 15L15 9M10 6l2-2a5 5 0 0 1 7 7l-2 2M14 18l-2 2a5 5 0 0 1-7-7l2-2' };
const i = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
let logos = 0; const logo = () => '<svg class="logo" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#8B6CFF"/><stop offset="1" stop-color="#D9CCFF"/></linearGradient></defs><g fill="none" stroke="url(#lg)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M32 24C26 18 17 16 7 17v32c10-1 19 1 25 7 6-6 15-8 25-7V17c-10-1-19 1-25 7zM32 24v32"/></g><g stroke="#ffcf7d" stroke-width="4.500" stroke-linecap="round"><path d="M22 10v-2M32 13V4M42 10V8"/></g></svg>'.replace(/lg/g, 'lg' + ++logos);
const btn = (act, label, icon, cls = '', more = '') => `<button class="btn ${cls}" data-do="${act}" ${more}>${icon ? i(icon) : ''}${label}</button>`;
const tickBox = on => `<i class="ck ${on ? 'on' : ''}">${i('tick')}</i>`;

/* ---------- books and papers: one list, a paper's id starts with p ---------- */
const st = id => (id[0] === 'p' ? S.papers : S.books)[id] ??= { page: 0 };
const isP = id => id[0] === 'p', KNOWN = [...BOOKS, ...PAPERS], flatT = s => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const known = x => KNOWN.find(k => k.id === x.id && flatT(k.title) === flatT(x.title)) || KNOWN.find(k => flatT(k.title) === flatT(x.title));
const shortOf = s => { const x = s.split(/[:：(（]/)[0].trim(); return x || s; };
const dress = x => ({ m: '', kind: 'own', by: '', pages: 0, ...x, short: known(x)?.short || shortOf(x.title) }), thing = id => { const x = S.extra.find(x => x.id === id); return x ? dress(x) : null; };
const items = paper => S.extra.filter(x => isP(x.id) === paper).map(dress).sort((a, b) => (a.m || '9') < (b.m || '9') ? -1 : (a.m || '9') > (b.m || '9') ? 1 : a.title.localeCompare(b.title));
const kindOf = k => S.kinds?.[k] || KINDS[k] || KINDS.own, kindName = k => kindOf(k)[L()] || kindOf(k)[0], kindCol = k => kindOf(k)[2];
const thisMonth = () => today().slice(0, 7);
// version 1 had 24 books and 12 papers built in: keep every one that was used, as a book of your own
function migrate(O) {
  if ((O.v || 1) >= 2) return O; O.extra ??= []; O.journal ??= [];
  const used = (id, o) => o && (o.file || o.page > 0 || o.done || o.swap || full(o.proof) || full(o.f)) || O.journal.some(j => j.id === id) || (O.cards || []).some(c => c.id === id);
  for (const k of KNOWN) { const p = isP(k.id), o = (p ? O.papers : O.books)?.[k.id]; if (!used(k.id, o) || O.extra.some(x => x.id === k.id)) continue; const w = o?.swap || k; O.extra.push({ id: k.id, title: w.title, by: w.by, pages: w.pages, kind: p ? 'science' : k.kind, m: '2027-' + String(k.m).padStart(2, '0'), u: o?.u || 1 }); }
  for (const x of O.extra) { x.kind ??= 'own'; x.m ??= ''; }
  for (const [id, o] of [...Object.entries(O.books || {}), ...Object.entries(O.papers || {})]) { // what was written in the old boxes moves into the journal
    const text = isP(id) ? o.f && !O.journal.some(j => j.id === id && j.sum) && [o.f.question, o.f.method, o.f.found, o.f.sum] : !o.done && o.proof && [o.proof.idea, o.proof.act, ...(o.proof.q || []), ...(o.proof.use || [])], x = (text || []).filter(s => s?.trim()).join('\n\n');
    if (x && !O.journal.some(j => j.j === 'old' + id)) O.journal.push({ j: 'old' + id, d: today(), ts: now().toISOString(), id, ch: '', text: x }); delete o.f; delete o.proof; delete o.swap; delete o.before;
  }
  for (const k of ['books', 'papers']) for (const id in O[k] || {}) if (!O.extra.some(x => x.id === id)) delete O[k][id];
  delete O.stop; O.v = 2; return O;
}
const log = () => S.log[today()] ??= { p: {}, from: {}, min: 0 };
function setPage(id, page, quiet) {
  const b = thing(id), s = st(id); page = Math.max(0, Math.round(page)); if (b.pages) page = Math.min(b.pages, page); if (page === s.page) return;
  const l = log(); l.from[id] ??= s.page; s.page = page; l.p[id] = Math.max(0, page - l.from[id]);
  if (s.done && b.pages && page < b.pages) delete s.done; if (!s.done && b.pages && page >= b.pages) { s.done = today(); burst(); toast(t('Finished: ', '读完了：') + b.short); }
  save(); if (!quiet) render();
}
const read = d => { const l = S.log[d]; return !!l && (l.min >= 10 || Object.values(l.p).some(x => x > 0)); };
const due = () => S.cards.filter(c => c.due <= today());
const chName = (c, k) => !c.t ? (k ? t('Part ', '第 ') + (k + 1) + t('', ' 部分') : t('Beginning', '开头')) : /^#\d+–\d+$/.test(c.t) ? t('Pages ', '第 ') + c.t.slice(1) + t('', ' 页') : c.t;

/* ---------- moving around ---------- */
function go(v, keep) { $('#toast').hidden = true; if (!keep) back.push(view); view = v; $('#pop').hidden = true; hideNote(); render(true); scrollTo(0, 0); }
const views = {};
function render(entering) {
  document.documentElement.dataset.theme = S.theme; document.documentElement.lang = L() ? 'zh-CN' : 'en';
  const V = views[view.v](), m = $('#main'); document.body.classList.toggle('reading', view.v === 'read'); if (view.v !== 'read') $('#side').hidden = true;
  $('#bar').innerHTML = (view.v === 'home' ? logo() : `<button class="rnd" data-do="back" aria-label="${t('Back', '返回')}">${i('back')}</button>`) + (V.left || '') + `<h1>${V.title}</h1>` + (V.tools || '') + (view.v !== 'settings' ? `<button class="rnd" data-do="go" data-v="settings" aria-label="${t('Settings', '设置')}">${i('gear')}</button>` : '');
  m.style.height = ''; m.className = (V.cls || '') + (entering && view.v !== 'read' ? ' go' : ''); m.innerHTML = V.html; showFab(); V.after?.(); if (entering) setTimeout(() => m.classList.remove('go'), 400);
}

/* ---------- home: five doors ---------- */
views.home = () => {
  const n = due().length, bs = items(false).length, ps = items(true).length, y = String(now().getFullYear()), done = S.extra.filter(x => st(x.id).done).length;
  const tile = (v, a, b, icon, name, sub, cls = '') => `<button class="tile ${cls}" style="--a:${a};--b:${b}" data-do="go" data-v="${v}">${i(icon)}<span><b>${name}</b><small>${sub}</small></span></button>`;
  return { title: '小书 <small>Little Library</small>', html: `<div class="tiles">${tile('library', '#7a3bf0', '#3c1494', 'shelf', t('Library', '书架'), bs ? t(`${bs} ${bs === 1 ? 'book' : 'books'}`, `${bs} 本书`) : t('Add your first book', '加第一本书'), 'wide')}${tile('journal', '#c2459b', '#7a1f63', 'note', t('Journal', '日记'), S.journal.length ? t(`${S.journal.length} ${S.journal.length === 1 ? 'entry' : 'entries'}`, `${S.journal.length} 篇`) : t('Your thoughts', '你的想法'))}${tile('papers', '#0f9a80', '#066451', 'paper', t('Papers', '论文'), ps ? t(`${ps} ${ps === 1 ? 'paper' : 'papers'}`, `${ps} 篇`) : t('Research', '研究'))}${tile('recall', '#e0672b', '#b13c12', 'brain', t('Recall', '回想'), n ? t(`${n} today`, `今天 ${n} 个`) : t('None today', '今天没有'))}${tile('year', '#2f74d6', '#173f91', 'year', t('My year', '我的一年'), t(`${done} finished`, `读完 ${done}`))}</div><p class="by">Pinganrufeng Studios</p>` };
};

/* ---------- the library, and the same shelf for papers ---------- */
const word = p => p ? t('paper', '论文') : t('book', '书');
const hits = p => {
  const q = (view.q || '').trim().toLowerCase(), all = items(p), list = q ? all.filter(b => [b.title, b.by, b.short, kindName(b.kind), b.m && monthName(b.m)].join(' ').toLowerCase().includes(q)) : all;
  if (!all.length) return `<section class="empty">${i(p ? 'paper' : 'shelf')}<p>${p ? t('No papers yet', '还没有论文') : t('Your shelf is empty', '书架是空的')}</p>${btn('add', p ? t('Add a paper', '加一篇论文') : t('Add a book', '加一本书'), 'plus', '', `data-p="${p ? 1 : ''}"`)}</section>`;
  if (!list.length) return `<p class="mute" style="text-align:center;padding:30px">${t('Nothing found.', '没有找到。')}</p>`;
  if (S.look === 'list') return `<section class="card names">${[...new Set(list.map(b => b.m))].map(m => `<h3>${m ? monthName(m) : t('No month yet', '还没定月份')}</h3>` + list.filter(b => b.m === m).map(b => { const s = st(b.id); return `<button class="line" data-do="open" data-id="${b.id}"><i class="dot" style="--k:${kindCol(b.kind)}"></i><span><b>${E(b.title)}</b>${b.by ? `<small>${E(b.by)}</small>` : ''}</span><em>${s.done ? '★' : s.page && b.pages ? Math.round(s.page / b.pages * 100) + '%' : ''}</em></button>`; }).join('')).join('')}</section>`;
  const per = innerWidth > 860 ? 12 : 6, rows = []; for (let a = 0; a < list.length; a += per) rows.push(list.slice(a, a + per));
  const tall = b => { let n = 0; for (const c of b.title) n = (n * 31 + c.codePointAt(0)) % 997; return b.pages ? Math.min(10, Math.round(b.pages / 50)) : 2 + n % 7; };
  return `<section class="card shelf">${rows.map(r => `<div class="plank">${r.map(b => { const s = st(b.id); return `<button class="spine ${s.done ? 'done' : ''}" style="--k:${kindCol(b.kind)};--t:${tall(b)}" data-do="open" data-id="${b.id}" title="${E(b.title)}" aria-label="${E(b.title)}"><span>${E(b.short)}</span><em>${s.done ? '★' : b.m ? monthName(b.m, 1) : ''}</em></button>`; }).join('')}</div>`).join('')}</section>`;
};
const shelfView = p => ({ title: p ? t('Papers', '论文') : t('Library', '书架'), tools: btn('add', t('Add', '添加'), 'plus', '', `data-p="${p ? 1 : ''}"`),
  html: `${items(p).length ? `<div class="find"><input type="search" id="find" placeholder="${t('Search', '搜索')}" value="${E(view.q || '')}" aria-label="${t('Search', '搜索')}"><button class="rnd" data-do="look" aria-label="${S.look === 'list' ? t('Show the shelf', '看书架') : t('Show names only', '只看书名')}" title="${S.look === 'list' ? t('Show the shelf', '看书架') : t('Show names only', '只看书名')}">${i(S.look === 'list' ? 'shelf' : 'list')}</button></div>` : ''}<div id="hits">${hits(p)}</div>`,
  after: () => { const f = $('#find'); if (f) f.oninput = () => { view.q = f.value; $('#hits').innerHTML = hits(p); }; } });
views.library = () => shelfView(false); views.papers = () => shelfView(true);
const SW = ['#f2a600', '#f47230', '#e0453f', '#e0567c', '#c65bd0', '#6a4ce2', '#257de0', '#0a93b5', '#17a5a0', '#128a52', '#4b7f2a', '#8a6a4a'];
function bookSheet(p, b) { // b: the one being changed
  const d = now(), ms = [], y = d.getFullYear(); for (let a = d.getMonth(); a <= 23; a++) ms.push(`${y + Math.floor(a / 12)}-${String(a % 12 + 1).padStart(2, '0')}`); if (b?.m && !ms.includes(b.m)) ms.unshift(b.m);
  const kinds = [...Object.keys(KINDS).filter(k => k !== 'own'), ...Object.keys(S.kinds || {}), 'own'], kd = b?.kind || (p ? 'science' : 'own');
  sheet(`<h2>${b ? t('Change', '修改') : p ? t('Add a paper', '加一篇论文') : t('Add a book', '加一本书')}</h2><label class="f">${t('Title', '书名')}<input type="text" id="nt" autocomplete="off" value="${E(b?.title || '')}"></label><div class="wrap" id="sug" hidden></div><label class="f">${t('Author', '作者')}<input type="text" id="na" autocomplete="off" value="${E(b?.by || '')}"></label>
  <label class="f">${t('Category', '分类')}<div class="pickk"><i class="dot" id="nd"></i><select id="nk">${kinds.map(k => `<option value="${k}" ${k === kd ? 'selected' : ''}>${E(kindName(k))}</option>`).join('')}<option value="+">${t('New category…', '新分类…')}</option></select></div></label><div id="newk" hidden><input type="text" id="nn" placeholder="${t('Category name', '分类名称')}"><div class="sw">${SW.map((c, n) => `<button data-do="sw" data-c="${c}" style="background:${c}" aria-label="${t('Colour', '颜色')} ${n + 1}" aria-pressed="${n === 0}"></button>`).join('')}</div></div>
  <label class="f">${t('Month to read it', '哪个月读')}<select id="nm"><option value="">${t('Not decided', '还没定')}</option>${ms.map(m => `<option value="${m}" ${m === b?.m ? 'selected' : ''}>${monthName(m)}</option>`).join('')}</select></label>
  <div class="btns">${btn('savebook', t('Save', '保存'), 'tick', '', `data-id="${b?.id || ''}" data-p="${p ? 1 : ''}"`)}${btn('shut', t('Cancel', '取消'), '', 'alt')}</div>`);
  const dot = () => { const k = $('#nk').value; $('#newk').hidden = k !== '+'; $('#nd').style.setProperty('--k', k === '+' ? $('.sw [aria-pressed=true]').dataset.c : kindCol(k)); }; $('#nk').onchange = dot; dot();
  $('#nt').oninput = () => { const q = flatT($('#nt').value), l = q.length < 3 || b ? [] : (p ? PAPERS : BOOKS).filter(k => flatT(k.title).includes(q) && !S.extra.some(x => flatT(x.title) === flatT(k.title))).slice(0, 3); $('#sug').hidden = !l.length; $('#sug').innerHTML = l.map(k => `<button class="chip" data-do="sug" data-id="${k.id}">${E(k.short || k.title)}</button>`).join(''); };
  if (!b) $('#nt').focus();
}
function saveBook(d) {
  const title = $('#nt').value.trim(); if (!title) return toast(t('Give it a title.', '写上书名。')); let kind = $('#nk').value;
  if (kind === '+') { const n = $('#nn').value.trim(); if (!n) return toast(t('Name the new category.', '给新分类起个名字。')); const old = [...Object.keys(KINDS), ...Object.keys(S.kinds ||= {})].find(k => kindOf(k).slice(0, 2).some(x => x.toLowerCase() === n.toLowerCase())); if (old) kind = old; else { kind = 'k' + uid(); S.kinds[kind] = [n, n, $('.sw [aria-pressed=true]').dataset.c]; } }
  const f = { title, by: $('#na').value.trim(), kind, m: $('#nm').value }; shut();
  if (d.id) { Object.assign(S.extra.find(x => x.id === d.id), f); save(); return render(); }
  const id = (d.p ? 'p' : 'x') + uid(); S.extra.push({ id, pages: 0, ...f }); st(id); save(); go({ v: 'book', id });
}

/* ---------- one book ---------- */
views.book = () => {
  const b = thing(view.id), s = st(b.id), k = known(b), free = !s.file && (k?.free || k?.file), pc = b.pages ? Math.round(s.page / b.pages * 100) : 0;
  return { title: E(b.short), tools: `<button class="rnd" data-do="more" data-id="${b.id}" aria-label="${t('More', '更多')}">${i('dots')}</button>`, html: `<section class="book" style="--k:${kindCol(b.kind)}"><div class="cover"><span>${E(b.short)}</span><small>${E(b.by)}</small></div><div class="in"><div><button class="tag" data-do="editb" data-id="${b.id}"><i class="dot"></i>${E(kindName(b.kind))}</button><button class="tag" data-do="editb" data-id="${b.id}">${b.m ? monthName(b.m) : t('Choose a month', '选月份')}</button>${s.done ? `<span class="tag good">★ ${t('Finished', '已读完')}</span>` : ''}<h2>${E(b.title)}</h2><p class="mute">${E(b.by)}</p></div>
   <div><div class="cap"><span>${t('Page', '第')} ${s.page}${b.pages ? ` / ${b.pages}` : ''}${t('', ' 页')}</span><span class="mute">${b.pages ? pc + '%' : ''}</span></div><div class="meter"><i style="width:${pc}%"></i></div></div>
   <div class="btns">${s.file ? btn('read', s.file.scan ? t('Read', '阅读') : t('Read or listen', '读或听'), s.file.scan ? 'book' : 'ear', '', `data-id="${b.id}"`) : btn('addfile', t('Add the file', '加入文件'), 'file', '', `data-id="${b.id}"`)}${free ? btn('free', t('Get the free copy', '获取免费版'), 'down', 'alt', `data-id="${b.id}"`) : ''}${btn('log', t('Log pages', '记页数'), 'pen', 'alt', `data-id="${b.id}"`)}${btn('write', t('Write in the journal', '写日记'), 'note', 'alt', `data-id="${b.id}"`)}</div></div></section>` };
};
const moreSheet = id => { const b = thing(id), s = st(id), row = (act, icon, name, cls = '') => `<button class="line ${cls}" data-do="${act}" data-id="${id}">${i(icon)}<span>${name}</span></button>`; sheet(`<h2>${E(b.short)}</h2><div>${row('editb', 'pen', t('Change title, category or month', '改书名、分类或月份'))}${row('addfile', 'file', s.file ? t('Change the file', '换文件') : t('Add the file', '加入文件'))}${row('delown', 'x', t('Remove', '移除'), 'bad')}</div>${s.file ? `<p class="mute" style="font-size:14px;overflow-wrap:anywhere">${E(s.file.name)}</p>` : `<p class="mute" style="font-size:14px">EPUB, PDF, Word, ${t('text', '文本')}</p>`}`); };

/* ---------- the journal: written by chapter, read as one book ---------- */
const srcName = j => { const x = j.id && thing(j.id); return [x ? x.short || x.title : j.id ? t('A removed book', '已移除的书') : t('My day', '今天'), j.ch].filter(Boolean).join(' · '); };
const entry = j => `<article class="entry"><div class="src"><span>${E(srcName(j))}</span><button data-do="edit" data-j="${j.j}" aria-label="${t('Edit', '修改')}">${i('pen')}</button></div>${j.q ? `<p class="ask">${E(j.q)}</p>` : ''}${j.quote ? `<p class="quote">${E(j.quote)}</p>` : ''}<p>${E(j.text)}</p></article>`;
views.journal = () => {
  const mode = view.mode ??= 'one', days = [...new Set(S.journal.map(j => j.d))].sort(), wide = innerWidth > 860, per = wide ? 2 : 1;
  let html;
  if (!S.journal.length) html = `<section class="spread"><div class="leaf"><h2>${t('My journal', '我的日记')}</h2><p class="mute">${t('All your thoughts, in one book.', '所有想法，合成一本书。')}</p><div class="btns" style="margin-top:22px">${btn('write', t('Write the first page', '写第一页'), 'pen')}</div></div><div class="leaf"></div></section>`;
  else if (mode === 'one') {
    const last = Math.max(0, Math.ceil(days.length / per) - 1), at = view.at = Math.min(view.at ?? last, last), show = days.slice(at * per, at * per + per);
    html = `<section class="spread">${[0, 1].slice(0, per).map(n => `<div class="leaf">${show[n] ? `<h2>${longDay(show[n])}</h2>${S.journal.filter(j => j.d === show[n]).map(entry).join('')}` : ''}</div>`).join('')}</section><div class="turn"><button class="rnd" data-do="leaf" data-n="-1" ${at ? '' : 'disabled style="opacity:.3"'} aria-label="${t('Earlier', '往前')}">${i('back')}</button><span class="mute">${at + 1} / ${last + 1}</span><button class="rnd" style="transform:scaleX(-1)" data-do="leaf" data-n="1" ${at < last ? '' : 'disabled'} aria-label="${t('Later', '往后')}">${i('back')}</button></div>`;
  } else {
    const q = (view.q || '').toLowerCase(), hit = S.journal.filter(j => (!q || [j.text, j.quote, j.q, srcName(j)].join(' ').toLowerCase().includes(q))), ids = [...new Set(hit.map(j => j.id || ''))];
    html = `<div class="row"><input type="search" id="find" placeholder="${t('Search', '搜索')}" value="${E(view.q || '')}" style="flex:1 1 260px;width:auto"></div><div id="hits" style="display:grid;gap:18px">${ids.map(id => { const x = id && thing(id), mine = hit.filter(j => (j.id || '') === id), chs = [...new Set(mine.map(j => j.ch || ''))]; return `<section class="card"><h3>${E(x ? x.title : id ? t('A removed book', '已移除的书') : t('My days', '我的日子'))}</h3>${chs.map(c => (c ? `<p style="font-weight:700;margin-top:12px">${E(c)}</p>` : '') + mine.filter(j => (j.ch || '') === c).map(j => `<div class="mute" style="font-size:14px;margin-top:8px">${longDay(j.d)}</div>` + entry(j)).join('')).join('')}</section>`; }).join('') || `<p class="mute">${t('Nothing found.', '没有找到。')}</p>`}</div>`;
  }
  return { title: t('Journal', '日记'), tools: `${btn('write', t('Write', '写'), 'pen')}${S.journal.length ? `<button class="rnd" data-do="pdf" aria-label="${t('Save as a PDF book', '存成 PDF')}" title="${t('Save as a PDF book', '存成 PDF')}">${i('down')}</button>` : ''}`, html: `${S.journal.length ? `<div class="seg"><button data-do="mode" data-m="one" aria-pressed="${mode === 'one'}">${t('By day', '按日子')}</button><button data-do="mode" data-m="by" aria-pressed="${mode === 'by'}">${t('By book', '按书')}</button></div>` : ''}${html}`,
    after: () => { const f = $('#find'); if (f) { f.oninput = () => { view.q = f.value; const p = f.selectionStart; render(); const g = $('#find'); g.focus(); g.setSelectionRange(p, p); }; } } };
};

async function writeSheet(o = {}) { if (writing()) return toast(t('Save what you are writing first.', '先保存正在写的内容。')); hideNote();
  const e = o.edit, id = e ? e.id : o.id ?? '', q = e?.quote;
  sheet(`<h2>${e ? t('Edit', '修改') : t('Write', '写日记')}</h2>${e?.q ? `<p class="big">${E(e.q)}</p>` : ''}${q ? `<p class="quote">${E(q)}</p>` : ''}
  <textarea id="jt" style="min-height:190px" aria-label="${t('My thoughts', '我的想法')}" placeholder="${t('My thoughts…', '我的想法…')}">${E(e?.text || '')}</textarea>
  <div class="two"><label class="f">${t('From', '来自')}<select id="jb"><option value="">${t('My day', '今天')}</option>${[...items(false), ...items(true)].map(b => `<option value="${b.id}" ${b.id === id ? 'selected' : ''}>${E(b.short)}</option>`).join('')}</select></label><label class="f">${t('Chapter', '章节')}<input type="text" id="jc" autocomplete="off" value="${E(e ? e.ch : o.ch || '')}"></label></div>
  ${e ? '' : `<label class="f">${t('Ask me later (optional)', '以后考考我（可不填）')}<input type="text" id="jq" autocomplete="off" placeholder="${t('A question', '一道题')}"></label>`}
  <div class="btns">${btn('savej', t('Save', '保存'), 'tick')}${btn('shut', t('Cancel', '取消'), '', 'alt')}${e ? btn('delj', t('Delete', '删除'), 'x', 'red', `data-j="${e.j}"`) : ''}</div>`);
  first = e?.text || ''; sheetData = o; const D0 = S.draft; if (!e && D0 && D0.id === id && D0.ch === (o.ch || '')) $('#jt').value = D0.text;
  $('#jt').oninput = () => { if (!e) { S.draft = { id, ch: o.ch || '', text: $('#jt').value }; save(); } }; $('#jt').focus();
  if (id && !thing(id)) $('#jb').insertAdjacentHTML('beforeend', `<option value="${E(id)}" selected>${t('A removed book', '已移除的书')}</option>`);
  $('#jb').onchange = () => { $('#jc').value = ''; };
}
function saveEntry() {
  const o = sheetData, text = $('#jt').value.trim(); if (!text) return toast(t('Write a line first.', '先写一句。'));
  const f = { id: $('#jb').value, ch: $('#jc').value.trim(), text };
  if (o.edit) Object.assign(o.edit, f, { again: today() });
  else { S.journal.push({ j: uid(), d: today(), ts: now().toISOString(), ...f }); const q = $('#jq').value.trim(); if (q) S.cards.push({ c: uid(), id: f.id, ch: f.ch, q, a: text, step: 0, due: plus(today(), 1) }); }
  delete S.draft; save(); shut(); toast(t('In your journal.', '已写进日记。')); render();
}
async function journalPdf() {
  const days = [...new Set(S.journal.map(j => j.d))].sort(), body = days.map(d => `<h2>${longDay(d)}</h2>` + S.journal.filter(j => j.d === d).map(j => `<div class="e"><b>${E(srcName(j))}</b>${j.q ? `<p><i>${E(j.q)}</i></p>` : ''}${j.quote ? `<blockquote>${E(j.quote)}</blockquote>` : ''}<p>${E(j.text)}</p></div>`).join('')).join('');
  const f = await ask('savePdf', `<!DOCTYPE html><meta charset="utf-8"><style>body{font:12px/1.65 Georgia,"Microsoft YaHei","Noto Serif SC","WenQuanYi Zen Hei",serif;color:#1d1033}h1{font-size:34px;margin:38vh 0 8px;text-align:center}.s{text-align:center;color:#666;page-break-after:always}h2{font-size:17px;margin:26px 0 6px;border-bottom:1px solid #ccc;page-break-after:avoid}.e{margin:0 0 14px}.e b{color:#4a1ba8;font-size:11px}p{margin:3px 0;white-space:pre-wrap}blockquote{margin:4px 0 4px 10px;padding-left:10px;border-left:2px solid #bbb;color:#555}</style><h1>${t('My journal', '我的日记')}</h1><p class="s">${longDay(days[0])} – ${longDay(days.at(-1))}</p>${body}`, t('My journal', '我的日记'));
  if (f) { toast(t('Saved: ', '已保存：') + f); ask('show', f); }
}


/* ---------- the journal button that floats over a book ---------- */
let N = null; // the open note: { j: entry, id, ch, quote }
const fab = $('#fab');
function showFab() { const on = view.v === 'read'; fab.hidden = !on || !!N; if (!on) return; fab.innerHTML = i('note'); fab.setAttribute('aria-label', t('Journal', '日记')); const f = S.fab ??= { r: 1, y: .62 }; fab.style.transition = ''; fab.style.top = Math.max(76, Math.min(innerHeight - 64, f.y * innerHeight)) + 'px'; fab.style.left = f.r ? innerWidth - 36 + 'px' : '-12px'; fab.classList.toggle('l', !f.r); }
{ let d = null; fab.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, l: fab.offsetLeft, t: fab.offsetTop, moved: false }; fab.setPointerCapture(e.pointerId); });
  fab.addEventListener('pointermove', e => { if (!d) return; const x = e.clientX - d.x, y = e.clientY - d.y; if (!d.moved && Math.hypot(x, y) < 7) return; d.moved = true; fab.style.transition = 'none'; fab.style.left = Math.max(0, Math.min(innerWidth - 56, d.l + x)) + 'px'; fab.style.top = Math.max(70, Math.min(innerHeight - 60, d.t + y)) + 'px'; });
  const up = () => { if (!d) return; const m = d.moved; d = null; if (!m) return; S.fab = { r: fab.offsetLeft + 28 > innerWidth / 2 ? 1 : 0, y: fab.offsetTop / innerHeight }; save(); showFab(); fab.dataset.just = '1'; setTimeout(() => fab.dataset.just = '', 60); };
  fab.addEventListener('pointerup', up); fab.addEventListener('pointercancel', up); fab.addEventListener('click', () => { if (fab.dataset.just !== '1') openNote(); }); }
const placeName = () => R.orig ? (R.d.chapters.length ? chName(R.d.chapters[chapterAt(st(R.id).pos.pg)], chapterAt(st(R.id).pos.pg)) : t('Page ', '第 ') + st(R.id).pos.pg + t('', ' 页')) : chName(R.d.chapters[R.c], R.c);
function openNote(quote) {
  hideNote(); const id = R.id, ch = placeName(), old = S.journal.findLast(j => j.id === id && j.ch === ch && j.d === today() && !j.q); N = { id, ch, quote: quote || old?.quote, j: quote && old?.quote ? null : old };
  if (quote && N.j) N.j.quote = quote; const el = $('#note');
  el.innerHTML = `<header>${i('note')}<b>${E(ch)}</b><button class="btn" data-do="hide">${t('Hide', '收起')}</button></header>${N.quote ? `<p class="quote">${E(N.quote)}</p>` : ''}<textarea aria-label="${t('My thoughts', '我的想法')}" placeholder="${t('My thoughts…', '我的想法…')}">${E(N.j?.text || '')}</textarea>`; el.hidden = false; document.body.classList.add('noting'); showFab();
  const a = el.querySelector('textarea'), n = N; a.oninput = () => { if (!n.j) { if (!a.value.trim()) return; n.j = { j: uid(), d: today(), ts: now().toISOString(), id: n.id, ch: n.ch, quote: n.quote, text: '' }; S.journal.push(n.j); } n.j.text = a.value; save(); }; a.focus(); a.setSelectionRange(a.value.length, a.value.length);
}
function hideNote() { if (!N) return; const j = N.j; if (j) { j.text = j.text.trim(); if (!j.text) S.journal = S.journal.filter(x => x !== j); save(); } N = null; const el = $('#note'); el.querySelector('textarea')?.blur(); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('noting'); showFab(); }

/* ---------- recall: your questions, your answers ---------- */
const STEPS = [1, 3, 7, 16, 35, 80];
views.recall = () => {
  const d = due(), c = d[0], next = S.cards.map(c => c.due).sort()[0];
  return { title: t('Recall', '回想'), html: (c ? `<section class="card" style="display:grid;gap:16px"><p class="mute">${E(srcName(c))} · ${t(`${d.length} left today`, `今天还有 ${d.length} 个`)}</p><p class="big">${E(c.q)}</p>${view.show === c.c ? `${view.try ? `<div><h3>${t('What you just said', '你刚才的回答')}</h3><p style="white-space:pre-wrap">${E(view.try)}</p></div>` : ''}<div><h3>${t('What you wrote after reading', '你读完时写的')}</h3><p class="quote">${E(c.a)}</p></div><div class="btns">${btn('knew', t('I had it', '想起来了'), 'tick', '', `data-c="${c.c}"`)}${btn('forgot', t('Not yet', '还没有'), '', 'alt', `data-c="${c.c}"`)}</div>` : `<label class="f">${t('Answer from memory first', '先凭记忆回答')}<textarea id="try"></textarea></label><div class="btns">${btn('reveal', t('Compare with my words', '和我写的比一比'), '', '', `data-c="${c.c}"`)}</div>`}</section>` : `<section class="card"><h3>${S.cards.length ? t('Nothing due today', '今天没有要回想的') : t('No questions yet', '还没有问题')}</h3><p class="mute">${S.cards.length ? t('Next one: ', '下一次：') + longDay(next) : t('Add a question when you write in the journal. It comes back here before you forget.', '写日记时加一道题，快忘记时它会回到这里。')}</p></section>`) + (S.cards.length ? `<section class="card"><h3>${t('All my questions', '所有问题')} · ${S.cards.length}</h3>${S.cards.map(c => `<div class="line"><span>${E(c.q)}<small>${E(srcName(c))} · ${c.due}</small></span><button class="rnd" data-do="delc" data-c="${c.c}" aria-label="${t('Delete', '删除')}">${i('x')}</button></div>`).join('')}</section>` : '') };
};


/* ---------- the year ---------- */
views.year = () => {
  const y = view.y ??= now().getFullYear(), Y = String(y), ls = Object.entries(S.log).filter(([d]) => d.startsWith(Y)), sum = l => Object.values(l.p).reduce((x, z) => x + z, 0), pages = ls.reduce((a, [, l]) => a + sum(l), 0), mins = ls.reduce((a, [, l]) => a + l.min, 0), T = today(), done = p => items(p).filter(b => (st(b.id).done || '').startsWith(Y)).length;
  const days = m => new Date(y, m, 0).getDate(), cell = (m, d) => { if (d > days(m)) return '<i class="no"></i>'; const k = `${Y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, l = S.log[k], n = l ? sum(l) : 0; return `<i class="${!read(k) ? '' : n >= 17 ? 'c' : n >= 8 ? 'b' : 'a'} ${k === T ? 't' : ''}" title="${k}${n ? ` · ${n} ${t('pages', '页')}` : ''}"></i>`; };
  const stat = (n, x) => `<div class="card"><b class="num">${n}</b><span class="mute">${x}</span></div>`, plan = S.extra.map(dress).filter(b => b.m.startsWith(Y)).sort((a, b) => a.m < b.m ? -1 : 1);
  return { title: t('My year', '我的一年'), html: `<div class="turn"><button class="rnd" data-do="yr" data-n="-1" aria-label="${t('Year before', '前一年')}">${i('back')}</button><b class="big">${y}</b><button class="rnd" style="transform:scaleX(-1)" data-do="yr" data-n="1" aria-label="${t('Next year', '后一年')}">${i('back')}</button></div><div class="stats">${stat(done(false), t('books', '本书'))}${stat(done(true), t('papers', '篇论文'))}${stat(pages.toLocaleString(), t('pages', '页'))}${stat(Math.round(mins / 60 * 10) / 10, t('hours', '小时'))}</div><section class="card"><div class="months">${Array.from({ length: 12 }, (_, m) => `<div><span>${monthName(`${Y}-${String(m + 1).padStart(2, '0')}`, 1)}</span>${Array.from({ length: 31 }, (_, d) => cell(m + 1, d + 1)).join('')}</div>`).join('')}</div></section>
  ${plan.length ? `<section class="card">${[...new Set(plan.map(b => b.m))].map(m => `<div class="line"><span><b>${monthName(m)}</b><small>${plan.filter(b => b.m === m).map(b => (st(b.id).done ? '★ ' : '') + E(b.title)).join('<br>')}</small></span></div>`).join('')}</section>` : ''}` };
};

/* ---------- settings ---------- */
let V = { rate: 0 }; const SIZE = { en: 67_687_821, zh: 16_614_896 }; // on a phone the natural voices are fetched once: V.en and V.zh say if they are there
 const mb = n => Math.round(n / 1e6) + ' MB';
/* a newer version, only when the person asks */
const PAGE = 'https://github.com/pinganrufeng/little-library/releases/latest'; let U = { s: '' };
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let n = 0; n < 3; n++) if (x[n] !== y[n]) return x[n] > y[n]; return false; };
const upd = () => U.s === 'found' ? `<p>${t('Version', '新版本')} ${E(U.version)} · ${mb(U.size)}</p>${U.notes ? `<p class="mute">${E(U.notes)}</p>` : ''}<div class="btns">${btn('getupdate', t('Update', '更新'), 'down')}</div>` : U.s === 'getting' ? `<div class="meter"><i id="ub" style="width:${U.p || 0}%"></i></div>` : U.s === 'checking' ? `<p class="mute">${t('Checking…', '正在检查…')}</p>` : U.s === 'error' ? `<p class="mute">${E(U.m)}</p><div class="btns">${btn('update', t('Try again', '再试一次'), '', 'alt')}${btn('uppage', t('Open the download page', '打开下载页面'), '', 'alt')}</div>` : `${U.s === 'latest' ? `<p class="mute">${t('You have the newest version.', '已经是最新版本。')}</p>` : ''}<div class="btns">${btn('update', t('Check for updates', '检查更新'), '', 'alt')}</div>`, drawUp = o => { if (o) U = o; const x = $('#up'); if (x) x.innerHTML = upd(); };
async function checkUpdate() { drawUp({ s: 'checking' }); try { const n = await ask('checkUpdate'), f = host.phone ? n.android.arm64 : n.windows; drawUp(newer(n.version, ver) ? { s: 'found', version: n.version, notes: n.notes?.[L() ? 'zh' : 'en'] || '', size: f.size } : { s: 'latest' }); } catch (e) { drawUp({ s: 'error', m: t('Could not check. Are you online?', '检查不了。联网了吗？') + ` (${e.message})` }); } }
async function getUpdate() { const u = U; if (T.on) pause(); hostSave?.(); drawUp({ ...u, s: 'getting', p: 0 }); try { const r = await ask('getUpdate'); drawUp({ ...u, s: 'found', notes: r === 'browser' ? t('Your browser is getting it. When it is done, open the file and press Install.', '浏览器正在下载。下载完打开文件，按安装。') : u.notes }); } catch (e) { drawUp({ ...u, s: 'error', m: t('The update stopped.', '更新中断了。') + ` (${e.message})` }); } }
views.settings = () => {
  const seg = (k, o) => `<div class="seg">${o.map(([v, n]) => `<button data-do="set" data-k="${k}" data-x="${v}" aria-pressed="${String(S[k]) === String(v)}">${n}</button>`).join('')}</div>`, r = rate();
  const vs = (lang, name) => V[lang] === false ? `<div class="row"><span>${name}</span>${getting === lang ? `<b class="vp">${percent()}</b>` : btn('getvoice', t(`Get it (${mb(SIZE[lang])})`, `下载（${mb(SIZE[lang])}）`), 'down', 'alt', `data-l="${lang}"`)}</div>` : `<div class="row"><span>${name}</span><div class="vs"><select data-voice="${lang}" aria-label="${name}">${VOICES.filter(v => v[3] === lang).map(v => `<option value="${v[0]}" ${S.voice[lang] === v[0] ? 'selected' : ''}>${v[1]} · ${two(v[2])}</option>`).join('')}</select><button class="rnd" data-do="try" data-l="${lang}" aria-label="${t('Listen', '试听')}">${i('play')}</button></div></div>`;
  return { title: t('Settings', '设置'), html: `<section class="card"><div class="row"><b>${t('Language', '语言')}</b>${seg('lang', [['en', 'English'], ['zh', '中文']])}</div><div class="row"><b>${t('Look', '外观')}</b>${seg('theme', [['dark', t('Dark', '深色')], ['light', t('Light', '浅色')]])}</div></section>
  <section class="card"><div class="row"><b>${t('Voice', '声音')}</b>${seg('own', [[false, t('Natural', '自然')], [true, host.phone ? t('Phone’s own', '手机自带') : t('Computer’s own', '电脑自带')]])}</div>${S.own ? '' : `<p class="mute">${t('Works offline', '不用上网')}${r ? ` · ${t(`makes ${r.toFixed(1)}× speaking speed here`, `合成速度 ${r.toFixed(1)} 倍`)}` : ''}</p>${vs('en', 'English')}${vs('zh', '中文')}`}</section>
  <section class="card"><h3>${t('Daily reminders', '每日提醒')}</h3>${(S.remind || []).map(x => `<div class="row"><b class="num" style="font-size:24px">${x}</b><button class="rnd" data-do="unring" data-x="${x}" aria-label="${t('Remove', '移除')}">${i('x')}</button></div>`).join('')}<div class="find" style="margin-top:8px"><input type="time" id="rt" value="20:00" aria-label="${t('Time', '时间')}">${btn('ring', t('Add', '添加'), 'plus')}</div></section>
  <section class="card"><div class="row"><b>${t('Updates', '更新')}</b><span class="mute">${E(ver)}</span></div><div id="up">${upd()}</div></section>
  <section class="card"><h3>${t('Backup', '备份')}</h3><div class="btns">${btn('export', t('Save a backup', '保存备份'), 'down', 'alt')}${btn('import', t('Open a backup', '打开备份'), 'file', 'alt')}${btn('clear', `${t('Clear saved speech', '清除已合成的语音')} <span id="cs"></span>`, 'x', 'alt')}</div></section>
  <p class="by">小书 Little Library ${E(ver)} · Pinganrufeng Studios<br>${t('Voice', '声音')}: Supertonic 2 (OpenRAIL-M), Piper<br>ONNX Runtime, PDF.js, JSZip, lamejs, Manrope</p>`, after: () => { document.querySelectorAll('[data-voice]').forEach(x => x.onchange = () => { if (T.on) pause(); S.voice[x.dataset.voice] = x.value; forget(); save(); }); ask('cache').then(n => { const c = $('#cs'); if (c) c.textContent = n ? `(${mb(n)})` : ''; }); } };
};

/* ---------- the reader: pages you swipe ---------- */
let R = null; // the open book: { id, d, len, total, orig, c: chapter on screen, p: page of it, n: pages in it }
const GAP = 36, cutUp = c => { const list = []; c.p.forEach((p, n) => sentences(p).forEach(s => list.push({ p: n, s, pg: c.n?.[n] }))); return list; };
const cut = c => R.cuts[c] ??= cutUp(R.d.chapters[c]), size = s => { const z = (s.match(/[\u3400-\u9fff]/g) || []).length; return z / 450 + (s.length - z) / 1600; };
async function openReader(id) {
  const s = st(id); if (!s.file) return; if (T.on && T.id !== id) pause(); if (R?.id === id) return go({ v: 'read', id });
  let d = await ask('readText', id);
  if (!d || d.v !== 3) { const was = d?.chapters?.[s.pos?.c]?.t, tl = d?.chapters?.map(c => c.t); try { d = await prepare(id); } catch (e) { return bookError(e); } if (was !== undefined) { const at = t => d.chapters.findIndex(c => c.t === t); s.pos = { ...s.pos, c: Math.max(0, at(was)), k: 0 }; const ch = {}; for (const n in s.ch || {}) { const k = at(tl[n]); if (k >= 0) ch[k] = s.ch[n]; } s.ch = ch; save(); } }
  const len = d.chapters.map(ch => ch.p.reduce((a, p) => a + p.length, 0)); if (T.id !== id) { forget(); T.id = null; } R = { id, d, len, total: len.reduce((a, b) => a + b, 0) || 1, orig: !d.chapters.length || !!s.orig, cuts: {}, z: 1, ready: new Map() };
  s.at = Date.now(); s.pos ??= { c: 0, k: 0, pg: 1 }; s.pos.c = Math.min(s.pos.c, Math.max(0, d.chapters.length - 1)); s.pos.k = Math.min(s.pos.k || 0, d.chapters.length ? cut(s.pos.c).length - 1 : 0); s.pos.pg ??= 1;
  go({ v: 'read', id }); early();
}
// the first sentences are made as soon as a book opens, so that Play answers at once
const early = () => { if (S.own || T.on || P || !R?.d.chapters.length) return; const l = cut(st(R.id).pos.c); for (let k = st(R.id).pos.k, n = 0; k < l.length && n < 5; k++) if (able(l[k].s)) { n++; ask('say', l[k].s.trim(), voiceOf(l[k].s), 5e5 + n, 'early').catch(() => {}); } };
views.read = () => {
  const b = thing(R.id);
  return { title: E(b.short), cls: 'read', left: `<button class="rnd" data-do="side" aria-label="${t('Chapters', '目录')}">${i('menu')}</button>`, tools: `<button class="rnd" data-do="aa" aria-label="${t('Page and voice', '页面和声音')}">Aa</button>`,
    html: `<div class="win"><article></article><button class="edge l" data-do="turn" data-n="-1" aria-label="${t('Previous page', '上一页')}">${i('back')}</button><button class="edge r" data-do="turn" data-n="1" aria-label="${t('Next page', '下一页')}">${i('back')}</button></div><div class="foot"><span id="fc"></span><span id="fp"></span></div>`, after: () => { showPlayer(); layout(); } };
};
const win = () => $('.win'), art = () => $('.win article');
function layout() { // sizes are set here only, so the keyboard does not move the page
  if (view.v !== 'read') return; const m = $('#main'), pl = $('#player'); m.style.height = innerHeight - $('#bar').offsetHeight - (pl.hidden ? 10 : pl.offsetHeight + 6) + 'px'; const s = st(R.id);
  if (R.orig) { art().className = 'sheetpage'; R.shots = new Map(); drawPage(); } else { const f = R.away; fill(f ? R.c : s.pos.c); show(f ? Math.min(R.p, R.n - 1) : pageOf(s.pos.k)); }
}
const headLen = c => c.h ?? (c.p[0] && flatT(c.p[0]) === flatT(c.t) ? 1 : 0);
function fill(c) {
  R.c = c; const ch = R.d.chapters[c], h = headLen(ch); let last = -1; const a = art(), W = win().clientWidth, wide = W > 820;
  a.className = 'text'; a.style.cssText = `--fs:${S.fs}px;column-gap:${GAP}px;column-width:${wide ? (W - GAP) / 2 : W}px;`;
  a.innerHTML = (h ? '' : `<h2>${E(chName(ch, c))}</h2>`) + cut(c).map((x, k) => { const o = x.p !== last ? (last >= 0 ? '</p>' : '') + (x.p < h ? '<p class="t">' : '<p>') : ''; last = x.p; return `${o}<s data-k="${k}">${E(x.s)}</s>`; }).join('') + '</p>';
  R.step = W + GAP; R.n = Math.max(1, Math.ceil((a.scrollWidth + GAP) / R.step - .02)); if (T.on || R.tap) mark(st(R.id).pos.k);
}
const pageOf = (k, f = 0) => { const x = $(`.text s[data-k="${k}"]`); if (!x) return 0; const l = art().getBoundingClientRect().left, rs = [...x.getClientRects()]; let w = rs.reduce((a, r) => a + r.width, 0) * f, r = rs[0]; for (const q of rs) { r = q; if (w <= q.width) break; w -= q.width; } return r ? Math.max(0, Math.floor((r.left - l + 2) / R.step)) : 0; };
function show(p, slide) { R.p = Math.max(0, Math.min(R.n - 1, p)); const a = art(); a.style.transition = slide ? 'transform .24s ease-out' : 'none'; a.style.transform = `translateX(${-R.p * R.step}px)`; foot(); }
const firstOn = p => { let hit = -1; for (const x of document.querySelectorAll('.text s')) { const k = +x.dataset.k, q = pageOf(k); if (q === p) return k; if (q < p) hit = k; else break; } return Math.max(0, hit); };
function foot() { const a = $('#fc'), b = $('#fp'); if (!a || !R) return; a.textContent = T.wait || (P ? `${t('Getting the voice ready', '正在准备声音')} ${Math.floor(P.i / P.list.length * 100)}%` : R.orig ? '' : chName(R.d.chapters[R.c], R.c)); b.textContent = R.orig ? `${st(R.id).pos.pg} / ${R.num || R.d.pages || ''}` : `${R.p + 1} / ${R.n}`; const away = T.on && R.away; b.innerHTML += away ? ` <button class="chip" data-do="follow">${i('ear')}${t('Back to the voice', '回到朗读')}</button>` : ''; }
function enter(dir) { const a = art(), to = R.orig ? 0 : -R.p * R.step; a.style.transition = 'none'; a.style.transform = `translateX(${to + dir * win().clientWidth}px)`; a.offsetWidth; a.style.transition = 'transform .24s ease-out'; a.style.transform = `translateX(${to}px)`; }
function turn(n) {
  if (!R || view.v !== 'read') return; const s = st(R.id); $('#pop').hidden = true;
  if (R.orig) { const to = s.pos.pg + n; if (to < 1 || to > (R.num || 1)) { if (n > 0 && to > R.num) reached(); return settle(); } if (n > 0) { s.far = s.pos.pg <= (s.far || 1) + 3 ? Math.max(s.far || 1, to) : s.far || 1; const b = thing(R.id), pg = Math.floor((b.pages || R.num) * s.far / R.num); if (pg > s.page && to < R.num) setPage(R.id, pg, true); } s.pos.pg = to; if (T.on) R.away = to !== T.pg; else voiceTo(to); drawPage(n); return save(); }
  let p = R.p + n, c = R.c; const last = R.d.chapters.length - 1;
  if (n > 0) { if (!T.on || !R.away) progress(R.c, p >= R.n ? 1 : firstOn(p) / cut(R.c).length); }
  if (p >= 0 && p < R.n) show(p, true); else if (p >= R.n) { if (c >= last) { reached(); return settle(); } fill(c + 1); show(0); enter(1); } else { if (!c) return settle(); fill(c - 1); show(R.n - 1); enter(-1); }
  place();
}
const settle = () => { if (R.orig) { const a = art(); a.style.transition = 'transform .2s'; a.style.transform = ''; } else show(R.p, true); };
function place() { // your place follows the page, or stays with the voice while it reads
  const s = st(R.id); if (T.on) { R.away = R.c !== s.pos.c || pageOf(s.pos.k, soundAt()) !== R.p; foot(); return; }
  R.away = false; R.tap = false; document.querySelectorAll('.text s.on').forEach(x => x.classList.remove('on')); const k = firstOn(R.p); if (R.c !== s.pos.c || k !== s.pos.k) { s.pos.c = R.c; s.pos.k = k; const pg = cut(R.c)[k]?.pg; if (pg) s.pos.pg = pg; T.wait = ''; } save(); foot();
}
const reached = () => { const b = thing(R.id); if (b.pages) setPage(R.id, b.pages, true); else if (!st(R.id).done) { st(R.id).done = today(); save(); burst(); } };
function progress(c, part) { // finished chapters and this one count; a jump in the list does not
  const s = st(R.id), n = s.ch ??= {}; if (part >= 1) n[c] ??= today(); let done = 0; R.len.forEach((l, k) => { if (n[k]) done += l; }); if (part < 1 && !n[c]) done += R.len[c] * part;
  const pg = Math.floor(thing(R.id).pages * done / R.total + 1e-6); if (pg > (s.page || 0)) setPage(R.id, pg, true); else save();
}
const chapterAt = pg => { let c = 0; R.d.chapters.forEach((x, n) => { if ((x.n?.[0] || 0) <= pg) c = n; }); return c; };
const voiceTo = pg => { if (!R.d.chapters.length) return; const s = st(R.id); for (let c = chapterAt(pg); c >= 0; c--) { const l = cut(c), k = l.findIndex(x => x.pg >= pg); if (k >= 0) { s.pos.c = c; s.pos.k = k; return; } if (c < chapterAt(pg)) return; } };
function jump(c, k = 0) { const s = st(R.id), on = T.on; if (on) pause(); s.pos = { ...s.pos, c, k }; const pg = cut(c)[k]?.pg; if (pg) s.pos.pg = pg; R.away = R.tap = false; save(); if (R.orig) drawPage(); else { fill(c); show(pageOf(k)); } showPlayer(); if (on) play(); }

/* the original pages of a PDF */
async function shot(pg, z) { // one page as a picture, kept for the next turn
  const key = pg + '|' + z; if (R.shots.has(key)) return R.shots.get(key); const own = R.shots, id = R.id, W = win().clientWidth, H = win().clientHeight - 4;
  const job = (async () => { const page = await (await openPdf(id)).getPage(pg), v1 = page.getViewport({ scale: 1 }), fit = Math.min(W / v1.width, H / v1.height); let q = fit * z * Math.min(devicePixelRatio, 3); q = Math.min(q, Math.sqrt(12e6 / (v1.width * v1.height))); const v = page.getViewport({ scale: q }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; c.dataset.w = v1.width * fit; await page.render({ canvasContext: c.getContext('2d'), viewport: v, canvas: c }).promise; return c; })();
  own.set(key, job); job.catch(() => own.delete(key)); for (const k of [...own.keys()]) if (own.size > 5 && Math.abs(parseInt(k) - pg) > 1) own.delete(k); return job;
}
async function drawPage(dir) {
  const s = st(R.id), me = R, turnNo = R.tn = (R.tn || 0) + 1; try { const doc = await openPdf(R.id); if (R !== me) return; R.num = doc.numPages; s.pos.pg = Math.max(1, Math.min(R.num, s.pos.pg || 1)); if (dir) R.z = 1; foot(); const pg = s.pos.pg, c = await shot(pg, R.z); if (R !== me || R.tn !== turnNo || view.v !== 'read' || !R.orig) return;
    zoomTo(c); art().replaceChildren(c); if (dir) enter(dir); else art().style.transform = ''; if (pg < R.num) shot(pg + 1, 1).catch(() => {}); } catch (e) { if (R === me && view.v === 'read') bookError(e); }
}
const zoomTo = c => { c.style.width = c.dataset.w * R.z + 'px'; win().classList.toggle('big', R.z > 1.02); };
function zoom(z, x, y) { const w = win(), c = art().firstChild; if (!c) return; z = Math.max(1, Math.min(4, z)); const r = z / R.z; x ??= w.clientWidth / 2; y ??= w.clientHeight / 2; const l = (w.scrollLeft + x) * r - x, tp = (w.scrollTop + y) * r - y; R.z = z; zoomTo(c); w.scrollLeft = l; w.scrollTop = tp; }
async function sharpen() { const me = R, z = R.z = Math.round(R.z * 4) / 4, pg = st(R.id).pos.pg, c = await shot(pg, z).catch(() => null); if (!c || R !== me || R.z !== z || st(R.id).pos.pg !== pg || view.v !== 'read' || !R.orig) return; zoomTo(c); art().replaceChildren(c); }

/* the ☰ list: chapters, or small pictures of the pages */
let seeing = null;
function openSide(mode) {
  const s = st(R.id), txt = R.d.chapters.length, pdf = s.file.ext === 'pdf'; mode ??= R.orig ? 'pages' : 'chapters'; if (!txt) mode = 'pages'; const here = R.orig ? chapterAt(s.pos.pg) : R.c; seeing?.disconnect(); seeing = null;
  const nav = $('#side nav'); nav.innerHTML = (txt && pdf ? `<div class="seg"><button data-do="sidem" data-m="chapters" aria-pressed="${mode === 'chapters'}">${t('Chapters', '章节')}</button><button data-do="sidem" data-m="pages" aria-pressed="${mode === 'pages'}">${t('Pages', '页面')}</button></div>` : `<h3>${mode === 'pages' ? t('Pages', '页面') : t('Chapters', '章节')}</h3>`) + (mode === 'chapters' ? `<div class="toc">${R.d.chapters.map((x, n) => `<button data-do="ch" data-n="${n}" aria-current="${n === here}"><span>${E(chName(x, n))}</span>${s.ch?.[n] ? i('tick') : ''}</button>`).join('')}</div>` : `<div class="thumbs">${Array.from({ length: R.num || R.d.pages || 0 }, (_, n) => `<button data-do="pg" data-n="${n + 1}" aria-current="${n + 1 === s.pos.pg}"><i></i><small>${n + 1}</small></button>`).join('')}</div>`);
  $('#side').hidden = false; nav.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' });
  if (mode === 'pages') { const id = R.id, want = new Set(); let busyT = false; const pump = async () => { if (busyT) return; busyT = true; while (want.size && !$('#side').hidden) { const b = want.values().next().value; want.delete(b); if (b.querySelector('canvas')) continue; try { const page = await (await openPdf(id)).getPage(+b.dataset.n), v1 = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: 130 * Math.min(2, devicePixelRatio) / v1.width }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await page.render({ canvasContext: c.getContext('2d'), viewport: v, canvas: c }).promise; b.querySelector('i').replaceChildren(c); } catch {} } busyT = false; };
    seeing = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) want.add(e.target); else { want.delete(e.target); e.target.querySelector('i').replaceChildren(); } pump(); }, { root: nav, rootMargin: '400px' }); nav.querySelectorAll('.thumbs button').forEach(b => seeing.observe(b)); }
}
const closeSide = () => { $('#side').hidden = true; seeing?.disconnect(); seeing = null; $('#side nav').innerHTML = ''; };
function aaSheet() {
  const s = st(R.id), txt = R.d.chapters.length, pdf = s.file.ext === 'pdf';
  sheet(`${txt && pdf ? `<div class="seg"><button data-do="orig" data-x="" aria-pressed="${!R.orig}">${t('Text', '文字')}</button><button data-do="orig" data-x="1" aria-pressed="${R.orig}">${t('Original pages', '原版页面')}</button></div>` : ''}<div class="row"><b>${R.orig ? t('Zoom', '缩放') : t('Text size', '字号')}</b><div class="btns">${btn('fs', 'A−', '', 'alt', 'data-n="-1"')}${btn('fs', 'A+', '', 'alt', 'data-n="1"')}</div></div>
  ${txt ? `<div>${!S.own ? P ? `<button class="line" data-do="unprep">${i('x')}<span>${t('Stop getting the voice ready', '停止准备声音')}</span></button>` : `<button class="line" data-do="prep" data-x="ch">${i('ear')}<span>${t('Get this chapter’s voice ready', '先准备好这一章的声音')}</span></button><button class="line" data-do="prep" data-x="all">${i('ear')}<span>${t('Get the whole book’s voice ready', '先准备好整本书的声音')}<small>${t('Best overnight, while charging', '适合晚上充电时')}</small></span></button>` : ''}<button class="line" data-do="mp3">${i('down')}<span>${t('Save this chapter as MP3', '把这一章存成 MP3')}</span></button></div>` : `<p class="mute">${t('These pages are pictures, so the voice can’t read them.', '这些页面是图片，语音读不了。')}</p>`}`);
}

/* fingers: swipe to turn, two fingers to zoom an original page */
{ let g = null; const main = $('#main'), on = e => view.v === 'read' && R && e.target.closest('.win'), dist = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); let tapAt = 0;
  main.addEventListener('touchstart', e => { if (!on(e)) return g = null; if (e.touches.length === 2 && R.orig) { g = { two: dist(e), z: R.z }; return; } if (e.touches.length > 1) return g = null; g = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now(), dx: 0 }; }, { passive: true });
  main.addEventListener('touchmove', e => { if (!g) return; if (g.two) { if (e.touches.length < 2) return; e.preventDefault(); const r = win().getBoundingClientRect(); zoom(g.z * dist(e) / g.two, (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top); return; }
    if (R.orig && R.z > 1.02) return; const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y; if (!g.go) { if (String(getSelection())) return g = null; if (Math.abs(dx) < 9) return; if (Math.abs(dy) > Math.abs(dx)) return g = null; g.go = true; } e.preventDefault(); g.dx = dx; const a = art(); a.style.transition = 'none'; a.style.transform = `translateX(${(R.orig ? 0 : -R.p * R.step) + dx}px)`; }, { passive: false });
  const end = e => { if (!g) return; const x = g; g = null; if (x.two) { if (R?.orig) sharpen(); return; } if (x.go) { const fast = Math.abs(x.dx) > 28 && Date.now() - x.at < 260; if (e.type === 'touchend' && (fast || Math.abs(x.dx) > win().clientWidth * .2)) turn(x.dx < 0 ? 1 : -1); else settle(); return; }
    if (R?.orig && e.type === 'touchend') { const n = Date.now(); if (n - tapAt < 320) { tapAt = 0; const r = win().getBoundingClientRect(); zoom(R.z > 1.02 ? 1 : 2.25, x.x - r.left, x.y - r.top); sharpen(); } else tapAt = n; } };
  main.addEventListener('touchend', end); main.addEventListener('touchcancel', end);
  let rest = 0; main.addEventListener('wheel', e => { if (!on(e)) return; if (e.ctrlKey && R.orig) { e.preventDefault(); zoom(R.z * (e.deltaY < 0 ? 1.12 : .89)); clearTimeout(rest); rest = setTimeout(sharpen, 200); return; } if (R.orig && R.z > 1.02) return; const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(d) < 12 || Date.now() < rest) return; rest = Date.now() + 320; turn(d > 0 ? 1 : -1); }, { passive: false });
}

/* ---------- the voice reads ---------- */
const spk = [new Audio(), new Audio()]; let cur = 0; const audio = () => spk[cur];
let T = { on: false, run: 0, got: new Map(), id: null, c: 0, sleep: 0, wait: '', seq: 0, next: '' };
const voiceOf = s => /[\u3400-\u9fff]/.test(s) ? S.voice.zh : S.voice.en, speakable = s => /[\p{L}\p{N}]/u.test(s), soundAt = () => { const a = audio(); return a.duration ? Math.min(.99, a.currentTime / a.duration) : 0; };
const guess = s => { const z = (s.match(/[\u3400-\u9fff]/g) || []).length; return z * .24 + (s.length - z) * .066 + .3; }; // seconds, before it is made
const lack = s => { const zh = /[\u3400-\u9fff]/.test(s); return (zh && V.zh === false) || (V.en === false && (!zh || /[a-z]/i.test(s))) ? (zh && V.zh === false ? 'zh' : 'en') : ''; }, able = s => speakable(s) && !lack(s); // a voice that has not been fetched yet
let getting = '', got = 0, asked = ''; const percent = () => Math.floor(got / SIZE[getting] * 100) + '%';
const voiceSheet = l => sheet(`<h2>${l === 'zh' ? t('Get the Chinese voice', '下载中文声音') : t('Get the natural voice', '下载自然声音')}</h2><p>${t(`One free download, ${mb(SIZE[l])}. Wi-Fi is best. Then it works offline.`, `免费下载一次，${mb(SIZE[l])}，最好用 Wi-Fi。之后不用上网。`)}</p><div class="btns">${btn('getvoice', t('Download', '下载'), 'down', '', `data-l="${l}"`)}${btn('playown', t('Use the phone’s voice for now', '先用手机自带的声音'), '', 'alt')}</div>`);
async function getVoice(l) {
  if (getting) return; getting = l; got = 0; ask('awake', true, t('Getting the voice', '正在下载声音'), ''); shut(); render(); toast(t('The voice is coming. You can keep reading.', '声音正在下载，你可以先读。'));
  try { await ask('getVoice', l); getting = ''; await learnRate(); T.plain = false; toast(t('The natural voice is ready.', '自然声音准备好了。')); } catch (e) { getting = ''; toast(t('The download stopped. Press again to continue it.', '下载中断了。再按一次会接着下载。') + ` (${e.message})`); }
  if (!T.on) ask('awake', false, '', ''); if (view.v === 'settings') render();
}
const own = () => S.own || T.plain; // the device's own voice, by choice or because the natural one is too slow here
const rate = () => V.rate || +localStorage.rate || 0, learnRate = () => ask('voiceInfo').then(v => { V = v; if (v.rate) localStorage.rate = v.rate; });
const keyAt = (c, k) => c + ':' + k;
const sound = (c, k) => { const key = keyAt(c, k); let g = T.got.get(key); if (!g) { const x = cut(c)[k]; g = { s: 0 }; g.p = ask('say', x.s.trim(), voiceOf(x.s), T.seq++, 'read').then(b => { g.s = b.byteLength / 8000; if (T.got.get(key) === g) setTimeout(nudge); return URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })); }); g.p.catch(() => { if (T.got.get(key) === g) T.got.delete(key); }); T.got.set(key, g); } return g; };
const forget = () => { for (const g of T.got.values()) g.p.then(URL.revokeObjectURL, () => {}); T.got.clear(); T.next = ''; ask('hush', 'read'); };
const nextOf = (c, k) => { const l = cut(c); for (k++; k < l.length; k++) if (speakable(l[k].s)) return k; return -1; };
function ahead(c, k) { // ask for the rest of this chapter, then the start of the next one
  const l = cut(c); for (let n = k; n < l.length; n++) if (able(l[n].s)) sound(c, n).p.catch(() => {}); if (c + 1 < R.d.chapters.length) { const m = cut(c + 1); for (let n = 0, a = 0; n < m.length && a < 25; n++) if (able(m[n].s)) { sound(c + 1, n).p.catch(() => {}); a++; } }
}
function runway(c, k) { // seconds ready in a row from here, and seconds still to be made before the chapter ends
  const l = cut(c); let ready = 0, gap = false, miss = 0; for (let n = k; n < l.length; n++) { if (!able(l[n].s)) continue; const g = T.got.get(keyAt(c, n)); if (g?.s && !gap) ready += g.s; else { gap = true; miss += g?.s ? 0 : guess(l[n].s); } } return { ready, miss, first: !!T.got.get(keyAt(c, nextOf(c, k - 1)))?.s || nextOf(c, k - 1) < 0 };
}
// Starting is allowed when the voice will stay ahead of the listener until the chapter ends. This is what stops it from stopping.
function wait(c, k) { const { ready, miss, first } = runway(c, k), v = S.speed, r = rate() || 1.2; if (first && !miss) return 0; const need = r > v * 1.12 ? Math.min(4.5 * v, ready + miss) : Math.max(8, (miss / (r * .93) - (ready + miss) / v) * r + ready); return first && ready >= need - .01 ? 0 : Math.max(1, (need - ready) / r); }
let go2 = null; const nudge = () => go2?.();
const minutes = s => s < 60 ? t(`${Math.max(5, Math.ceil(s / 5) * 5)} s`, `${Math.max(5, Math.ceil(s / 5) * 5)} 秒`) : t(`${Math.ceil(s / 60)} min`, `${Math.ceil(s / 60)} 分钟`);
async function runwayReady(c, k, run) { // resolves when it can play without a stop
  let n = 0;
  for (;;) { if (run !== T.run) return false; const w = wait(c, k); if (!w) break; if (n++ % 4 === 0) await learnRate(); T.wait = t('Getting the voice ready', '正在准备声音') + (w > 8 ? ` · ${minutes(w)}` : '…'); foot(); showPlayer(); if (w > 25 && rate()) { T.plain = true; T.wait = ''; ask('hush', 'read'); T.got.clear(); foot(); showPlayer(); toast(t('The natural voice is too slow here, so your device’s own voice reads.', '自然声音在这台设备上太慢，先用自带的声音读。')); step(k, run); return false; }
    const g = T.got.get(keyAt(c, nextOf(c, k - 1))); if (!g && nextOf(c, k - 1) >= 0) ahead(c, k); await new Promise(ok => { const x = setTimeout(ok, 2500); go2 = () => { clearTimeout(x); go2 = null; ok(); }; }); if (g) await Promise.race([g.p, new Promise(ok => setTimeout(ok, 50))]); }
  T.wait = ''; foot(); showPlayer(); return run === T.run;
}
async function play(k) {
  if (!R.d.chapters.length) return; if (P) stopPrep();
  const s = st(R.id); if (R.orig && !T.on && cut(s.pos.c)[s.pos.k]?.pg !== s.pos.pg) voiceTo(s.pos.pg); if (k === undefined) k = s.pos.k; if (T.id !== R.id) { forget(); T.id = R.id; } else if (!T.got.has(keyAt(s.pos.c, nextOf(s.pos.c, k - 1)))) forget();
  stopSound(); T.on = true; R.away = false; const run = ++T.run; T.c = s.pos.c; s.pos.k = k; ask('awake', true, ...playing()); step(k, run);
}
async function step(k, run) {
  const s = st(R.id); let c = s.pos.c; if (run !== T.run) return; k = nextOf(c, k - 1);
  if (k < 0) { progress(c, 1); s.pos.k = 0; if (T.sleep === 'ch' || c >= R.d.chapters.length - 1) { T.sleep = 0; if (c >= R.d.chapters.length - 1) reached(); return pause(); }
    c = T.c = ++s.pos.c; ask('awake', true, ...playing()); return step(0, run); }
  s.pos.k = k; const x = cut(c)[k]; T.pg = x.pg; if (x.pg && !(R.away && R.orig)) s.pos.pg = x.pg; progress(c, k / cut(c).length); follow(0); showPlayer();
  if (own() || lack(x.s)) { const u = new SpeechSynthesisUtterance(x.s); u.lang = /[\u3400-\u9fff]/.test(x.s) ? 'zh-CN' : 'en-US'; u.rate = S.speed; u.onend = () => run === T.run && step(k + 1, run); u.onerror = e => { if (run === T.run) { pause(); toast(e.message || t('The voice stopped.', '声音停了。')); } }; speechSynthesis.speak(u); return; }
  ahead(c, k); let url; const me = keyAt(c, k), warm = T.next === me;
  try { if (!warm) { if (!T.got.get(me)?.s || T.cold !== run) { T.cold = run; if (!await runwayReady(c, k, run)) return; } url = await sound(c, k).p; } } catch (e) { if (run === T.run) { T.wait = ''; pause(); toast(t('The voice stopped: ', '声音停了：') + e.message); } return; }
  if (run !== T.run) return; if (warm) cur ^= 1; const a = audio(); if (!warm) a.src = url; T.next = '';
  a.playbackRate = S.speed; a.preservesPitch = true; a.onended = () => run === T.run && step(k + 1, run); a.play().catch(() => {});
  const cn = nextOf(c, k), [nc, nk] = cn >= 0 ? [c, cn] : c + 1 < R.d.chapters.length ? [c + 1, nextOf(c + 1, -1)] : [-1, -1]; // the next sentence waits in the second speaker
  if (nk >= 0 && able(cut(nc)[nk].s)) sound(nc, nk).p.then(u => { if (run === T.run && st(R.id).pos.k === k && st(R.id).pos.c === c) { const o = spk[cur ^ 1]; o.onended = null; o.src = u; o.load(); T.next = keyAt(nc, nk); } }, () => {});
  for (const [o, g] of T.got) { const [oc, ok] = o.split(':').map(Number); if (oc < c || (oc === c && ok < k - 2)) { g.p.then(URL.revokeObjectURL, () => {}); T.got.delete(o); } } if (k % 8 === 0) learnRate();
}
function follow(f) { // the page goes where the voice is
  if (!R || view.v !== 'read' || T.id !== R.id) return; const s = st(R.id); if (R.orig) { if (R.away && s.pos.pg !== T.pg) return; R.away = false; if (T.pg && T.pg !== R.drawn) { R.drawn = T.pg; const d = s.pos.pg; s.pos.pg = T.pg; drawPage(d === T.pg && !R.first ? 0 : 1); } return; }
  if (R.away) { if (R.c === s.pos.c && pageOf(s.pos.k, f) === R.p) { R.away = false; foot(); } else return; }
  if (R.c !== s.pos.c) { fill(s.pos.c); show(0); enter(1); } mark(s.pos.k); const p = pageOf(s.pos.k, f); if (p !== R.p) show(p, true);
}
const mark = k => { document.querySelectorAll('.text s.on').forEach(x => x.classList.remove('on')); $(`.text s[data-k="${k}"]`)?.classList.add('on'); };
const stopSound = () => { for (const a of spk) { a.onended = null; a.dataset.quiet = '1'; a.pause(); setTimeout(() => a.dataset.quiet = '', 50); } T.next = ''; speechSynthesis.cancel(); }, playing = () => { const b = T.id && thing(T.id); return b ? [b.short, R && R.id === T.id && R.d.chapters.length ? chName(R.d.chapters[st(T.id).pos.c], st(T.id).pos.c) : ''] : ['', '']; };
function pace(v) { // heard at once with the natural voice, from the next sentence with the device's own
  S.speed = Math.round(Math.max(.5, Math.min(2, v)) * 20) / 20; for (const a of spk) a.playbackRate = S.speed; if ($('#sv')) { $('#sv').textContent = S.speed + '×'; $('#sr').value = S.speed; } save(); showPlayer();
}
function pause() { T.on = false; T.run++; T.wait = ''; stopSound(); ask('awake', !!P, ...playing()); if (rate() > S.speed * 1.12 || view.v !== 'read') forget(); if (R) R.away = false; if (R && view.v === 'read' && T.id === R.id && !R.orig && R.c === st(R.id).pos.c) mark(st(R.id).pos.k); foot(); showPlayer(); flush(); }

/* make the voice of a chapter or a book before it is needed */
let P = null; // { id, list: [[text]], i }
async function prep(all) {
  const s = st(R.id), me = P = { id: R.id, i: 0, list: R.d.chapters.flatMap((_, c) => all ? c >= s.pos.c ? cut(c) : [] : c === (R.orig ? s.pos.c : R.c) ? cut(c) : []).filter(x => able(x.s)).map(x => x.s.trim()) }, name = thing(R.id).short; ask('awake', true, name, t('Getting the voice ready', '正在准备声音')); foot();
  try { for (const x of me.list) { if (P !== me) return; await ask('say', x, voiceOf(x), 1e6 + me.i, 'prep'); me.i++; if (me.i % 3 === 0) foot(); } if (P !== me) return; T.plain = false; toast(t('The voice is ready: ', '声音准备好了：') + name); } catch (e) { if (P === me) toast(e.message); } finally { if (P === me) { P = null; ask('awake', T.on, ...playing()); foot(); learnRate(); } }
}
const stopPrep = () => { P = null; ask('hush', 'prep'); if (!T.on) ask('awake', false, '', ''); foot(); };

function showPlayer() {
  const el = $('#player'), inRead = view.v === 'read', on = inRead ? R.d.chapters.length > 0 : T.on; const was = el.hidden; el.hidden = !on; document.body.classList.toggle('playing', !!on); if (!on) return;
  const id = inRead ? R.id : T.id, b = thing(id), s = st(id), sleep = T.sleep ? (T.sleep === 'ch' ? '1' : Math.max(1, Math.ceil((T.sleep - Date.now()) / 6e4)) + 'm') : '';
  el.innerHTML = `${inRead ? '' : `<button class="what" data-do="read" data-id="${id}"><b>${E(b.short)}</b><small>${E(T.wait || chName(R.d.chapters[s.pos.c], s.pos.c))}</small></button>`}<button data-do="speed" aria-label="${t('Speed', '速度')}">${S.speed}×</button><button data-do="skip" data-n="-1" aria-label="${t('Previous sentence', '上一句')}">${i('prev')}</button><button class="go ${T.wait ? 'wait' : ''}" data-do="toggle" aria-label="${T.on ? t('Pause', '暂停') : t('Play', '播放')}">${i(T.on ? 'pause' : 'play')}</button><button data-do="skip" data-n="1" aria-label="${t('Next sentence', '下一句')}">${i('next')}</button><button data-do="sleep" aria-label="${t('Sleep timer', '定时停止')}" class="nap">${i('moon')}${sleep}</button>`;
}
let lastTouch = 0; for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, () => lastTouch = Date.now(), { passive: true });
setInterval(() => { // reading time: the voice is on, or someone is really at the page
  if ((T.on && !T.wait) || (view.v === 'read' && document.hasFocus() && Date.now() - lastTouch < 12e4)) { log().min += .25; save(); }
  if (typeof T.sleep === 'number' && T.sleep && Date.now() > T.sleep) { T.sleep = 0; pause(); } else if (T.sleep) showPlayer();
}, 15e3);

/* ---------- files ---------- */
async function prepare(id) {
  busy(t('Opening…', '正在打开…')); closePdf(id);
  try { const s = st(id), d = await parseBook(id, s.file.ext, p => busy(t('Opening… ', '正在打开… ') + Math.round(p * 100) + '%')); if (!d.chapters.length && !d.scan) throw new Error('empty'); s.file.scan = !!d.scan; const x = S.extra.find(x => x.id === id); if (x && !x.pages) x.pages = d.pages || Math.max(1, Math.round(d.chapters.reduce((a, c) => a + c.p.reduce((b, p) => b + size(p), 0), 0))); await ask('writeText', id, d); return d; } finally { busy(); }
}
const bookError = e => toast({ locked: t('This file is locked by the shop that sold it.', '这个文件被商店加了锁，打不开。'), type: t('Use an EPUB, PDF, Word, text or web page file.', '请用 EPUB、PDF、Word、文本或网页文件。'), empty: t('No text was found in this file.', '文件里没有找到文字。') }[e.message] || t('This file could not be opened: ', '打不开这个文件：') + e.message);
async function took(id, f) { if (!f) return; const s = st(id); leave(id); s.file = f; delete s.pos; delete s.ch; delete s.far; delete s.orig; try { await prepare(id); toast(s.file.scan ? t('Added. Its pages are pictures, so you read it as it is.', '已加入。页面是图片，直接看原版。') : t('Ready to read and hear.', '可以读，也可以听了。')); } catch (e) { delete s.file; ask('removeBook', id); bookError(e); } save(); render(); }

/* ---------- pop-ups ---------- */
let sheetData = null, first = ''; const writing = () => !$('#sheet').hidden && $('#jt') && $('#jt').value.trim() !== first.trim(), away = () => writing() ? toast(t('Save it first, or press Cancel.', '先保存，或者按取消。')) : shut(), sheet = html => { $('#sheet section').innerHTML = html; $('#sheet').hidden = false; }, shut = () => { hush(); $('#sheet').hidden = true; $('#sheet section').innerHTML = ''; sheetData = null; };
const logSheet = id => { const b = thing(id), s = st(id); sheet(`<h2>${E(b.short)}</h2><div class="two keep"><label class="f">${t('I am on page', '我读到第几页')}<input type="number" id="lp" min="0" value="${s.page}"></label><label class="f">${t('Of', '一共')}<input type="number" id="lt" min="0" value="${b.pages || ''}"></label></div><div class="wrap">${[5, 10, 20].map(n => `<button class="chip" data-do="addp" data-n="${n}">+${n}</button>`).join('')}<button class="chip" data-do="addp" data-n="all">${t('Finished', '读完了')}</button></div><div class="btns">${btn('savelog', t('Save', '保存'), 'tick', '', `data-id="${id}"`)}${btn('shut', t('Cancel', '取消'), '', 'alt')}</div>`); $('#lp').select(); };
const yes = (msg, act, more) => sheet(`<h2>${msg}</h2><div class="btns">${btn(act, t('Yes', '是的'), '', 'red', more)}${btn('shut', t('Cancel', '取消'), '', 'alt')}</div>`);
function burst() { const b = document.createElement('div'); b.className = 'burst'; b.innerHTML = Array.from({ length: 36 }, (_, n) => `<i style="--r:${n * 10}deg;--d:${120 + n % 5 * 55}px;background:${['#ffcf7d', '#b79cff', '#ee7fac', '#28d3b0'][n % 4]}"></i>`).join(''); document.body.append(b); setTimeout(() => b.remove(), 1500); }

/* ---------- reminders that ring, every day ---------- */
const setBells = () => ask('reminders', S.remind || [], [t('Time to read', '该读书了'), t('Read', '读书'), t('In 10 minutes', '十分钟后'), t('Stop', '停止')]);
let bell = null; const hush = () => { if (bell) { clearInterval(bell.every); bell.ctx.close(); bell = null; } };
function ringNow() { // on the computer; a phone rings through Android itself
  if (bell || $('#busy').hidden === false) return; if (T.on) pause(); const ctx = new AudioContext(), ding = () => [0, .22, .44].forEach((at, n) => { const o = ctx.createOscillator(), g = ctx.createGain(), a = ctx.currentTime + at; o.frequency.value = [784, 988, 1319][n]; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.4, a + .015); g.gain.exponentialRampToValueAtTime(.001, a + 1.1); o.connect(g).connect(ctx.destination); o.start(a); o.stop(a + 1.2); });
  let n = 0; ding(); bell = { ctx, every: setInterval(() => ++n > 30 ? hush() : ding(), 2000) }; if (!writing()) sheet(`<h2 id="bell">${t('Time to read', '该读书了')}</h2><div class="btns">${btn('bellread', t('Read', '读书'), 'book')}${btn('belllater', t('In 10 minutes', '十分钟后'), '', 'alt')}${btn('shut', t('Stop', '停止'), '', 'alt')}</div>`); else setTimeout(hush, 8000);
}
const lastBook = () => { const l = S.extra.filter(x => st(x.id).file && !st(x.id).done); return l.sort((a, b) => (st(b.id).at || 0) - (st(a.id).at || 0))[0]; };

/* ---------- everything you can press ---------- */
const jid = d => S.journal.find(j => j.j === d.j), D = {
  back: () => { hideNote(); const v = back.pop() || { v: 'home' }; view = (v.v === 'read' && !R) || (v.v === 'book' && !thing(v.id)) ? { v: 'home' } : v; if (view.v === 'home') back = []; render(true); showPlayer(); scrollTo(0, 0); },
  go: d => { go({ v: d.v }); showPlayer(); }, open: d => { go({ v: 'book', id: d.id }); showPlayer(); }, away, shut: () => { if ($('#jt') && S.draft) { delete S.draft; save(); } shut(); },
  look: () => { S.look = S.look === 'list' ? 'shelf' : 'list'; save(); render(); }, add: d => bookSheet(!!d.p), editb: d => bookSheet(isP(d.id), thing(d.id)), savebook: saveBook, more: d => moreSheet(d.id),
  sug: d => { const k = KNOWN.find(k => k.id === d.id); $('#nt').value = k.title; $('#na').value = k.by; if (k.kind) $('#nk').value = k.kind; const m = '2027-' + String(k.m).padStart(2, '0'); if ([...$('#nm').options].some(o => o.value === m)) $('#nm').value = m; $('#nk').onchange(); $('#sug').hidden = true; }, sw: (d, e) => { document.querySelectorAll('.sw button').forEach(x => x.setAttribute('aria-pressed', x === e)); $('#nk').onchange(); },
  read: d => openReader(d.id), log: d => logSheet(d.id), addp: d => { const x = $('#lp'), all = +$('#lt').value; if (d.n === 'all') { if (!all) { $('#lt').focus(); return toast(t('How many pages does it have?', '一共多少页？')); } x.value = all; } else x.value = Math.min(all || 1e4, +x.value + +d.n); },
  savelog: d => { const b = S.extra.find(x => x.id === d.id), all = Math.max(0, Math.min(1e4, Math.round(+$('#lt').value || 0))), pg = Math.max(0, Math.min(1e4, +$('#lp').value || 0)); b.pages = all; if (all && st(d.id).page > all) st(d.id).page = all; if (all && st(d.id).done && pg < all) delete st(d.id).done; setPage(d.id, pg, true); save(); shut(); render(); },
  write: d => writeSheet({ id: d.id || '' }), savej: saveEntry, edit: d => writeSheet({ edit: jid(d) }), delj: d => yes(t('Delete this entry?', '删除这一篇？'), 'delj2', `data-j="${d.j}"`), delj2: d => { S.journal = S.journal.filter(j => j.j !== d.j); save(); shut(); render(); }, hide: hideNote,
  mode: d => { view.mode = d.m; render(true); }, leaf: d => { view.at += +d.n; render(true); }, pdf: journalPdf, yr: d => { view.y += +d.n; render(); },
  reveal: d => { view.try = $('#try').value.trim(); view.show = d.c; render(); }, knew: d => { const c = S.cards.find(c => c.c === d.c); c.step = Math.min(STEPS.length - 1, c.step + 1); c.due = plus(today(), STEPS[c.step]); view.try = view.show = ''; save(); render(true); }, forgot: d => { const c = S.cards.find(c => c.c === d.c); c.step = 0; c.due = plus(today(), 1); view.try = view.show = ''; save(); render(true); }, delc: d => { S.cards = S.cards.filter(c => c.c !== d.c); save(); render(); },
  delown: d => yes(t('Remove it and its file?', '移除它和它的文件？'), 'delown2', `data-id="${d.id}"`), delown2: d => { leave(d.id); S.extra = S.extra.filter(x => x.id !== d.id); delete (isP(d.id) ? S.papers : S.books)[d.id]; ask('removeBook', d.id); save(); shut(); back = [{ v: 'home' }]; go({ v: isP(d.id) ? 'papers' : 'library' }, true); showPlayer(); },
  addfile: async d => { if (!$('#sheet').hidden) shut(); try { await took(d.id, await ask('pickBook', d.id)); } catch (e) { bookError(e); } },
  free: async d => { const b = known(thing(d.id)), url = b.free?.[0] || b.file; busy(t('Getting the free copy…', '正在获取免费版…')); let f; try { f = await ask('free', d.id, url); } catch (e) { busy(); toast(t('Save the file in your browser, then add it here.', '请在浏览器里保存，再加进来。')); return ask('link', b.free?.[1] || url); } busy(); took(d.id, f); },
  side: () => openSide(), sidem: d => openSide(d.m), unside: closeSide, ch: d => { closeSide(); jump(+d.n); }, pg: d => { closeSide(); const s = st(R.id), on = T.on; if (on) pause(); s.pos.pg = +d.n; voiceTo(+d.n); R.z = 1; save(); if (R.orig) { R.drawn = +d.n; drawPage(); if (on) play(); } else jump(s.pos.c, s.pos.k); },
  turn: d => turn(+d.n), aa: aaSheet, follow: () => { const s = st(R.id); R.away = false; if (R.orig) { s.pos.pg = T.pg; drawPage(); } else { if (R.c !== s.pos.c) fill(s.pos.c); mark(s.pos.k); show(pageOf(s.pos.k, soundAt()), true); } foot(); },
  orig: d => { shut(); const s = st(R.id), o = !!d.x; if (o === R.orig) return; R.orig = o; if (o) s.orig = 1; else delete s.orig; R.away = false; R.z = 1; if (o) s.pos.pg = cut(s.pos.c)[s.pos.k]?.pg || s.pos.pg; else if (!T.on && cut(s.pos.c)[s.pos.k]?.pg !== s.pos.pg) voiceTo(s.pos.pg); R.drawn = s.pos.pg; save(); render(); },
  fs: d => { if (R.orig) { zoom(R.z + .5 * d.n); return sharpen(); } S.fs = Math.max(14, Math.min(34, S.fs + 2 * d.n)); save(); layout(); },
  toggle: () => { if (T.on) return pause(); const l = cut(st(R.id).pos.c).map(x => lack(x.s)).find(Boolean); if (l && !S.own && !getting && asked !== l) { asked = l; return voiceSheet(l); } play(); }, playown: () => { shut(); play(); }, getvoice: d => getVoice(d.l), update: checkUpdate, getupdate: getUpdate, uppage: () => ask('link', PAGE), skip: d => { const s = st(R.id), l = cut(s.pos.c), k = Math.max(0, Math.min(l.length - 1, s.pos.k + +d.n)); if (T.on) return play(k); s.pos.k = k; R.tap = true; if (R.orig) { const pg = l[k].pg; if (pg !== s.pos.pg) { s.pos.pg = pg; drawPage(); } } else { if (R.c !== s.pos.c) fill(s.pos.c); mark(k); show(pageOf(k), true); } save(); },
  speed: () => { sheet(`<h2>${t('Reading speed', '朗读速度')} <b id="sv" class="num">${S.speed}×</b></h2><div class="slide"><button class="rnd" data-do="pace" data-n="-0.05" aria-label="${t('Slower', '慢一点')}">−</button><input type="range" id="sr" min="0.5" max="2" step="0.05" value="${S.speed}" aria-label="${t('Reading speed', '朗读速度')}"><button class="rnd" data-do="pace" data-n="0.05" aria-label="${t('Faster', '快一点')}">+</button></div><div class="btns">${btn('pace', t('Normal', '正常'), '', 'alt', 'data-n="0"')}${btn('shut', t('Done', '好了'), 'tick')}</div>`); $('#sr').oninput = e => pace(+e.target.value); }, pace: d => pace(+d.n ? S.speed + +d.n : 1), sleep: () => sheet(`<h2>${t('Stop the sound after', '多久后停止')}</h2><div class="wrap">${[10, 15, 30, 45, 60].map(n => `<button class="chip" data-do="nap" data-n="${n}">${n} ${t('min', '分钟')}</button>`).join('')}<button class="chip" data-do="nap" data-n="ch">${t('This chapter', '这一章')}</button><button class="chip" data-do="nap" data-n="0">${t('Off', '不停')}</button></div>`), nap: d => { T.sleep = d.n === 'ch' ? 'ch' : +d.n ? Date.now() + d.n * 6e4 : 0; shut(); showPlayer(); },
  prep: d => { shut(); const no = cut(st(R.id).pos.c).map(x => lack(x.s)).find(Boolean); if (no) return getting ? toast(t('The voice is still coming.', '声音还在下载。')) : voiceSheet(no); if (T.on) pause(); prep(d.x === 'all'); }, unprep: () => { shut(); stopPrep(); },
  mp3: async () => { if (P) stopPrep(); const n = R.orig ? st(R.id).pos.c : R.c, c = R.d.chapters[n], list = cut(n).filter(x => speakable(x.s)), no = list.map(x => lack(x.s)).find(Boolean); if (no) return getting ? toast(t('The voice is still coming.', '声音还在下载。')) : voiceSheet(no); if (T.on) pause(); sheet(`<h2>${t('Making the MP3', '正在制作 MP3')}</h2><div class="meter"><i id="mk" style="width:0"></i></div><div class="btns">${btn('stopmake', t('Stop', '停止'), 'x', 'alt')}</div>`); try { const zh = list.filter(x => /[\u3400-\u9fff]/.test(x.s)).length > list.length / 2, f = await ask('makeAudio', { name: `${thing(R.id).short} - ${String(n + 1).padStart(2, '0')} ${chName(c, n)}`, voice: zh ? S.voice.zh : S.voice.en, list: list.map(x => x.s.trim()) }); if ($('#mk')) shut(); if (f) { toast(t('Saved: ', '已保存：') + f); ask('show', f); } } catch (e) { if ($('#mk')) shut(); toast(e.message); } }, stopmake: () => { ask('hush', 'make'); shut(); },
  set: d => { if (d.k === 'own') { if (T.on) pause(); T.plain = false; } S[d.k] = d.x === 'true' ? true : d.x === 'false' ? false : d.x; save(); render(); }, try: async d => { if (T.on) pause(); busy(t('One moment…', '请稍等…')); try { const b = await ask('say', d.l === 'zh' ? '你好！今天我们一起读书吧。' : 'Hello. Which book shall we read together today?', S.voice[d.l], 0, 'try'); busy(); stopSound(); const a = audio(); a.src = URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })); a.playbackRate = S.speed; a.play(); } catch (e) { busy(); toast(e.message); } },
  ring: async () => { const x = $('#rt').value; if (!/^\d\d:\d\d$/.test(x)) return; S.remind = [...new Set([...S.remind || [], x])].sort(); save(); render(); try { const r = await setBells(); toast(r === 'open' ? t('It rings while the app is open.', 'App 开着时会响。') : r === 'quiet' ? t('Allow notifications for Little Library, or it can’t ring.', '请允许小书发通知，不然响不了。') : t(`It will ring every day at ${x}.`, `每天 ${x} 会响。`)); } catch (e) { toast(e.message); } }, unring: d => { S.remind = S.remind.filter(x => x !== d.x); save(); render(); setBells(); },
  bellread: () => { shut(); const b = lastBook(); b ? openReader(b.id) : go({ v: 'library' }); }, belllater: () => { shut(); setTimeout(ringNow, 6e5); toast(t('I will ring again in 10 minutes.', '十分钟后再响。')); },
  export: async () => { const f = await ask('exportAll', S); if (f) toast(t('Saved: ', '已保存：') + f); }, import: async () => { try { const s = await ask('importAll'); if (s) { importing = s; sheet(`<h2>${t('Open this backup', '打开这个备份')}</h2><p>${t('Join keeps both. The newest version of each thing wins.', '合并会保留两边，同一条以最新的为准。')}</p><div class="btns">${btn('joinin', t('Join', '合并'), 'tick')}${btn('import2', t('Replace everything here', '替换这里的全部内容'), '', 'red')}${btn('shut', t('Cancel', '取消'), '', 'alt')}</div>`); } } catch { toast(t('That is not a Little Library backup.', '这不是小书的备份。')); } }, joinin: () => { if (T.on) pause(); const n = join(importing); R = null; T.id = null; flush(); shut(); render(true); toast(t(`Joined. ${n} things were newer.`, `已合并，更新了 ${n} 条。`)); }, import2: async () => { if (T.on) pause(); T.id = null; const mine = { ...S.books, ...S.papers }; S = migrate({ ...fresh(), v: 1, ...importing }); newVoice(); for (const id in mine) if (mine[id].file && thing(id)) st(id).file = mine[id].file; await checkFiles(); R = null; seen = null; back = []; view = { v: 'home' }; flush(); shut(); render(true); }, clear: async () => { await ask('clearCache'); forget(); render(); },
  lang: d => { S.lang = d.x; save(); $('#splash').classList.add('out'); setTimeout(() => $('#splash').hidden = true, 420); render(true); },
  note: () => { const q = picked; $('#pop').hidden = true; getSelection().removeAllRanges(); openNote(q); }
}; let importing, picked = '', ver = '';
document.addEventListener('click', e => {
  const s = e.target.closest('.text s'); if (s && !String(getSelection())) { const w = win().getBoundingClientRect(), x = (e.clientX - w.left) / w.width; if (w.width < 821 && (x < .12 || x > .88)) return turn(x < .5 ? -1 : 1); const k = +s.dataset.k, q = st(R.id).pos; q.c = R.c; q.k = k; if (T.on) return play(k); R.tap = true; mark(k); save(); return; }
  const b = e.target.closest('[data-do]'); if (b && !b.disabled) { e.preventDefault(); D[b.dataset.do]?.(b.dataset, b); }
});
const offer = () => { const g = getSelection(), x = String(g).trim(), p = $('#pop'); if (view.v !== 'read' || x.length < 3 || !g.anchorNode?.parentElement?.closest('.text')) { p.hidden = true; return; } picked = x; const r = g.getRangeAt(0).getBoundingClientRect(); p.innerHTML = `<button data-do="note">${t('Write about this', '写想法')}</button>`; p.hidden = false; p.style.left = Math.max(8, Math.min(innerWidth - 170, r.left)) + 'px'; p.style.top = (host.phone ? Math.min(innerHeight - 70, r.bottom + 24) : Math.max(8, r.top - 60)) + 'px'; };
if (host.phone) { let w; document.addEventListener('selectionchange', () => { clearTimeout(w); w = setTimeout(offer, 450); }); } else document.addEventListener('mouseup', () => setTimeout(offer, 10));
addEventListener('scroll', () => $('#pop').hidden = true, { passive: true });
addEventListener('keydown', e => { const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName); if (e.key === 'Escape') { if (hostBackStep()) return; if (!typing && view.v !== 'home') D.back(); } if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !$('#sheet').hidden && !$('#jt')) { e.preventDefault(); $('#sheet .btn:not(.alt)')?.click(); return; } if (typing || !$('#sheet').hidden) return; if (e.code === 'Space' && e.target.tagName !== 'BUTTON' && !$('#player').hidden) { e.preventDefault(); D.toggle(); } if (view.v === 'read' && /^(Arrow(Left|Right)|Page(Up|Down))$/.test(e.key)) { e.preventDefault(); turn(/Left|Up/.test(e.key) ? -1 : 1); } });
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f || view.v !== 'book') return; const id = view.id; try { await took(id, await ask('dropBook', id, f.name, new Uint8Array(await f.arrayBuffer()))); } catch (x) { bookError(x); } });
for (const a of spk) { a.addEventListener('pause', () => { if (a === audio() && T.on && !T.wait && !a.ended && a.src && a.readyState > 2 && a.dataset.quiet !== '1') pause(); }); /* a phone call, or another app took the speaker */ a.addEventListener('timeupdate', () => { if (a === audio() && T.on) follow(soundAt()); }); }
window.hostPress = w => { if (w === 'next' || w === 'prev') { if (R && T.id) D.skip({ n: w === 'next' ? 1 : -1 }); } else if ((w === 'play') !== T.on && T.id && R) D.toggle(); };
const hostBackStep = () => { if (N) { hideNote(); return true; } if (!$('#side').hidden) { closeSide(); return true; } if (!$('#sheet').hidden) { away(); return true; } return false; };
window.hostBack = () => { if (hostBackStep()) return true; if (view.v !== 'home') { D.back(); return true; } return false; }; window.hostSave = () => flush();
addEventListener('beforeunload', () => flush());
let wide = innerWidth > 860, sized = 0; addEventListener('resize', () => { const flip = wide !== innerWidth > 860; wide = innerWidth > 860; if (view.v === 'read') { showFab(); if (N || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; clearTimeout(sized); sized = setTimeout(layout, 120); } else if (flip && ['journal', 'library', 'papers'].includes(view.v)) { view.at = undefined; render(); } });
host.on((n, d) => { if (n === 'update' && U.s === 'getting') { U.p = d / U.size * 100; const x = $('#ub'); if (x) x.style.width = U.p + '%'; } if (n === 'voice') { got = d; const x = $('.vp'); if (x) x.textContent = percent(); } if (n === 'remind') { if (d === 'read') D.bellread(); else ringNow(); } if (n === 'make' && $('#mk')) $('#mk').style.width = d.done / d.all * 100 + '%'; });
let seenDay = ''; setInterval(() => { if (seenDay !== today()) { seenDay = today(); if (view.v === 'home') render(); } }, 6e4);
async function checkFiles() { const have = await ask('shelves'); for (const k of ['books', 'papers']) for (const id in S[k]) if (S[k][id].file && !have.includes(id)) { delete S[k][id].file; delete S[k][id].pos; } }
const leave = id => { if (P?.id === id) stopPrep(); if (T.id === id) { if (T.on) pause(); forget(); T.id = null; } if (R?.id === id) R = null; };
// the voices of 1.0 and 1.1 are gone: start with the new ones
const newVoice = () => { if (VOICES.some(v => v[0] === S.voice?.en)) return false; S.voice = fresh().voice; S.own = false; delete S.slowOk; return true; };
// someone new finds one short free book and one free paper, to try reading and listening at once
async function gift() {
  if (S.gift) return; const isNew = !S.extra.length && !S.journal.length; S.gift = 1; if (!isNew) return save();
  for (const [id, file, x] of [['gift1', 'as-a-man-thinketh.md', { title: 'As a Man Thinketh', by: 'James Allen', kind: 'self' }], ['pgift', 'fiction-and-empathy.pdf', { title: 'How Does Fiction Reading Influence Empathy?', by: 'P. Matthijs Bal, Martijn Veltkamp', kind: 'science' }]])
    try { const b = new Uint8Array(await (await fetch('gift/' + file)).arrayBuffer()); let s = ''; for (let n = 0; n < b.length; n += 32768) s += String.fromCharCode(...b.subarray(n, n + 32768)); const f = await ask('giveBook', id, file, btoa(s)); S.extra.push({ id, pages: 0, m: today().slice(0, 7), ...x }); st(id).file = f; } catch { S.extra = S.extra.filter(x => x.id !== id); }
  save(); render();
}
(async () => {
  const r = await ask('start'); ver = r.version; V = await ask('voiceInfo'); if (r.state) S = migrate({ ...fresh(), v: 1, ...r.state }); if (newVoice()) { delete localStorage.rate; ask('clearCache'); } await checkFiles(); stamp(); seenDay = today(); render(true); if (S.remind?.length) setBells().catch(() => {}); ask('ready'); gift();
  if (!S.lang) { const x = $('#splash'); x.innerHTML = `${logo()}<h1>小书</h1><h2>Little Library</h2><div class="langs"><button data-do="lang" data-x="en">English</button><button data-do="lang" data-x="zh">中文</button></div>`; x.hidden = false; }
})();
}
