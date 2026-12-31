// Turns an EPUB, PDF, Word, text or web file into { chapters: [{ t: title, p: [paragraph…], n: [page…] }] }
window.parseBook = async (id, ext, step) => {
  const data = await (await fetch(host.at.book + id)).arrayBuffer();
  const clean = s => s.replace(/\u00ad/g, '').replace(/[\s\u00a0]+/g, ' ').trim();
  const text = () => { let s = new TextDecoder('utf-8', { fatal: true }); try { return s.decode(data); } catch { try { return new TextDecoder('gb18030', { fatal: true }).decode(data); } catch { return new TextDecoder('windows-1252').decode(data); } } };
  const HEAD = /^(chapter|part|book|section|lesson|introduction|preface|foreword|prologue|epilogue|conclusion|appendix|afterword)\b.{0,80}$|^第\s*[一二三四五六七八九十百零\d]+\s*[章回节课部].{0,40}$/i;
  const split = paras => { // plain paragraphs into chapters, at headings
    const out = []; let c = { t: '', p: [], n: [] };
    for (const [p, n, h] of paras) {
      if (h || (p.length < 90 && HEAD.test(p))) { if (c.p.length) out.push(c); c = { t: p, p: [], n: [] }; }
      c.p.push(p); c.n.push(n);
    }
    if (c.p.length) out.push(c); return out;
  };
  const blocks = doc => { // reads headings, paragraphs and list items in order
    const out = [], B = new Set('P,H1,H2,H3,H4,H5,H6,LI,BLOCKQUOTE,PRE,DIV,SECTION,ARTICLE,TD,TH,DT,DD,FIGCAPTION,BODY,TR,TABLE,UL,OL'.split(','));
    let run = ''; const push = h => { const s = clean(run); run = ''; if (s) out.push([s, h]); };
    const walk = (n, h) => {
      for (const k of n.childNodes) {
        if (k.nodeType === 3) run += k.nodeValue;
        else if (k.nodeType === 1) {
          const tag = k.tagName.toUpperCase();
          if (/^(SCRIPT|STYLE|NAV|RT|RP|SVG|HEAD)$/.test(tag)) continue;
          if (tag === 'BR') { run += ' '; continue; }
          if (B.has(tag)) { push(h); const g = /^H[1-3]$/.test(tag) ? +tag[1] : h; walk(k, g); push(g); } else walk(k, h);
        }
      }
    };
    walk(doc.body || doc.documentElement, 0); push(0); return out;
  };
  if (ext === 'epub') {
    const zip = await JSZip.loadAsync(data), xml = async (f, type = 'application/xml') => { const e = zip.file(f) || zip.file(decodeURIComponent(f)); return e && new DOMParser().parseFromString(await e.async('string'), type); };
    if (zip.file('META-INF/encryption.xml') && /enc#(aes|kw)|adobe\.com\/adept|EncryptedKey/i.test(await zip.file('META-INF/encryption.xml').async('string'))) throw new Error('locked');
    const all = (d, n) => [...d.getElementsByTagNameNS('*', n)];
    const opfPath = all(await xml('META-INF/container.xml'), 'rootfile')[0].getAttribute('full-path'), opf = await xml(opfPath);
    const join = (from, to) => { const s = from.split('/').slice(0, -1); for (const x of to.split('#')[0].split('/')) x === '..' ? s.pop() : x !== '.' && s.push(x); return s.join('/'); };
    const items = Object.fromEntries(all(opf, 'item').map(i => [i.getAttribute('id'), { f: join(opfPath, i.getAttribute('href')), p: i.getAttribute('properties') || '', m: i.getAttribute('media-type') }]));
    const names = {}, nav = Object.values(items).find(i => i.p.split(' ').includes('nav')), ncx = Object.values(items).find(i => i.m === 'application/x-dtbncx+xml');
    if (nav) { const d = await xml(nav.f, 'text/html'); const root = [...d.querySelectorAll('nav')].find(n => /toc/.test(n.getAttribute('epub:type') || n.id || 'toc')); root?.querySelectorAll('a[href]').forEach(a => { const f = join(nav.f, a.getAttribute('href')); names[f] ??= clean(a.textContent); }); }
    if (ncx && !Object.keys(names).length) { const d = await xml(ncx.f); d && all(d, 'navPoint').forEach(n => { const c = all(n, 'content')[0], l = all(n, 'text')[0]; if (c && l) names[join(ncx.f, c.getAttribute('src'))] ??= clean(l.textContent); }); }
    const spine = all(opf, 'itemref').map(r => items[r.getAttribute('idref')]).filter(Boolean), chapters = [];
    for (const [i, it] of spine.entries()) {
      step?.(i / spine.length); const d = await xml(it.f, 'text/html'); if (!d) continue;
      const b = blocks(d); if (!b.length) continue;
      const title = names[it.f] || b.find(x => x[1])?.[0], len = b.reduce((a, x) => a + x[0].length, 0);
      if (!title && chapters.length) { chapters.at(-1).p.push(...b.map(x => x[0])); continue; } // the same chapter, continued
      if (!title && len < 20) continue;
      chapters.push({ t: (title || '').slice(0, 120), p: b.map(x => x[0]) });
    }
    if (chapters.length < 3) { // one long file: use its headings
      const flat = chapters.flatMap(c => c.p.map(p => [p, null, false])), s = split(flat); if (s.length > chapters.length) return { v: 3, chapters: s };
    }
    return { v: 3, chapters };
  }
  if (ext === 'docx') {
    const zip = await JSZip.loadAsync(data), d = new DOMParser().parseFromString(await zip.file('word/document.xml').async('string'), 'application/xml');
    return { v: 3, chapters: split([...d.getElementsByTagName('w:p')].map(p => { const st = p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') || ''; return [clean([...p.getElementsByTagName('*')].map(x => x.tagName === 'w:t' ? x.textContent : /^w:(tab|br)$/.test(x.tagName) ? ' ' : '').join('')), null, /^(heading|title)\s*1?$/i.test(st)]; }).filter(x => x[0])) };
  }
  if (/^x?html?$/.test(ext)) return { v: 3, chapters: split(blocks(new DOMParser().parseFromString(text(), 'text/html')).map(([p, h]) => [p, null, h && h < 3])) };
  if (ext === 'txt' || ext === 'md') {
    const raw = text().replace(/\r/g, ''), gap = /\n\s*\n/.test(raw);
    return { v: 3, chapters: split(raw.split(gap ? /\n\s*\n/ : /\n/).map(p => { const h = ext === 'md' && /^\s*#{1,2} /.test(p); return [clean(p.replace(/^\s*#{1,6} /, '').replace(/(\*\*|__|`)/g, '')), null, h]; }).filter(x => x[0])) };
  }
  // PDF
  const doc = await openPdf(id), pages = [], count = doc.numPages;
  for (let i = 1; i <= count; i++) {
    if (i % 5 === 0) step?.(i / count);
    const page = await doc.getPage(i), H = page.view[3] - page.view[1], items = (await page.getTextContent()).items, lines = []; let cur = null;
    for (const it of items) {
      if (it.str === undefined) continue;
      const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10;
      if (cur && Math.abs(cur.y - y) < Math.max(cur.h, h) * .55 && x > cur.x1 - h * 2 && x < cur.x1 + h * 6) { cur.s += (x - cur.x1 > h * .18 && !/\s$/.test(cur.s) && !/^\s/.test(it.str) ? ' ' : '') + it.str; cur.x1 = x + it.width; if (it.str.trim()) cur.h = Math.max(cur.h, h); }
      else if (it.str.trim()) { cur = { s: it.str, x, x1: x + it.width, y, h, top: (y - page.view[1]) / H }; lines.push(cur); }
    }
    pages.push(lines.map(l => ({ ...l, s: clean(l.s) })).filter(l => l.s)); page.cleanup();
  }
  const letters = pages.reduce((a, p) => a + p.reduce((b, l) => b + l.s.length, 0), 0);
  const odd = pages.reduce((a, p) => a + p.reduce((b, l) => b + (l.s.match(/[\ufffd\ue000-\uf8ff\u0000-\u0008]/g) || []).length, 0), 0);
  if (letters < 40 * count || odd > letters * .2) return { v: 3, chapters: [], scan: true, pages: count }; // a picture of each page, or letters that mean nothing
  // running heads and page numbers: short lines at the edge that repeat
  const edge = l => l.top > .9 || l.top < .09, sig = s => s.replace(/\d+/g, '#').toLowerCase(), seen = {};
  for (const p of pages) for (const s of new Set(p.filter(edge).map(l => sig(l.s)))) seen[s] = (seen[s] || 0) + 1;
  const sizes = {}; for (const p of pages) for (const l of p) { const k = Math.round(l.h * 2) / 2; sizes[k] = (sizes[k] || 0) + l.s.length; }
  const body = +Object.entries(sizes).sort((a, b) => b[1] - a[1])[0][0], paras = []; let last = null;
  const marks = [];
  try { const top = (await doc.getOutline()) || [], deep = o => o.items?.length && (top.length < 4 || /^(part|book|section)\b|^第.{1,4}[部编篇]/i.test(o.title.trim())); for (const o of top.flatMap(o => deep(o) ? [o, ...o.items] : [o])) { const dest = typeof o.dest === 'string' ? await doc.getDestination(o.dest) : o.dest; if (dest) marks.push([clean(o.title), (typeof dest[0] === 'object' ? await doc.getPageIndex(dest[0]) : dest[0]) + 1]); } } catch {}
  // where each chapter title of the PDF's own list stands on its page, so that a chapter starts at its title and not at the page
  const flat = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), bare = s => flat(s).replace(/^(chapter|part)?\d+/, '') || flat(s), heads = new Map(), used = marks.map(() => 0);
  marks.forEach(([t, n], m) => { const p = pages[n - 1] || [], T = flat(t), Q = bare(t); if (!T) return; let best = null;
    for (let a = 0; a < p.length && !best; a++) { let j = ''; for (let k = a; k < Math.min(p.length, a + 6); k++) { if (heads.has(p[k])) break; j += p[k].s + ' '; const J = flat(j); if (J === T || bare(j) === Q) { best = [a, k]; if (J === T || k + 1 >= p.length || !T.startsWith(flat(j + p[k + 1].s))) break; } if (J.length > T.length + 14) break; } }
    if (best) { for (let k = best[0]; k <= best[1]; k++) heads.set(p[k], m); used[m] = 1; } });
  // a research paper without a list of its own: the usual section names, alone on a line
  const SEC = /^(\d+\.?\s+|[IVX]+\.\s+)?(abstract|introduction|background|related work|(materials and )?methods?|methodology|results|results and discussion|(general )?discussion|conclusions?|limitations|acknowledge?ments|references|(study|experiment) \d)$/i, secs = marks.length < 3;
  const han = /[\u3400-\u9fff]$/, cutsAt = {};
  pages.forEach((p, i) => {
    const right = p.map(l => l.x1).sort((a, b) => a - b)[Math.floor(p.length * .8)] || 0; let prev = null;
    for (const l of p) {
      const hd = heads.get(l);
      if (hd !== undefined) { if (cutsAt[hd] === undefined) { cutsAt[hd] = paras.length; last = [l.s, i + 1, true, hd]; paras.push(last); } else last[0] += ' ' + l.s; prev = null; continue; }
      if (secs && SEC.test(l.s) && !edge(l)) { last = [l.s, i + 1, true, -1]; paras.push(last); prev = null; continue; }
      if (last?.[3] !== undefined) { last = [l.s, i + 1, l.h > body * 1.18 && l.s.length < 120]; if (!(edge(l) && /^[\divxlc\s|–-]+$/i.test(l.s))) { paras.push(last); prev = l; } else last = paras.at(-1); continue; }
      if (edge(l) && (/^[\divxlc\s|–-]+$/i.test(l.s) || (l.s.length < 90 && seen[sig(l.s)] >= Math.max(3, count * .12)))) continue;
      const big = l.h > body * 1.18 && l.s.length < 120, gap = prev && Math.abs(prev.y - l.y) > Math.max(l.h, prev.h) * 1.95 && prev.y > l.y, indent = prev && l.x - prev.x > l.h * .9 && l.x - prev.x < l.h * 5 && prev.y > l.y;
      const ended = last && /[.!?。！？:”"’)]$/.test(last[0]);
      // a sentence that is not finished goes on, whatever the page or the letter size does; a title in capitals stands alone
      const goes = last && !ended && /^[a-z]/.test(l.s) && /[a-z,;–—-]$|\b[AI]$/.test(last[0]) && !(last[2] && !big && last[0].length < 45), caps = last && !/[a-z\u3400-\u9fff]/.test(last[0]) && /[A-Z]{2,}.*[A-Z]{2,}/.test(last[0]) && /^[A-Z“"].*[a-z]/.test(l.s);
      const fresh = !last || !goes && (caps || big !== last[2] || (prev ? gap || (indent && ended) || (ended && prev.x1 < right - l.h * 3 && prev.y > l.y) : ended && (i === 0 || /^[A-Z0-9“"•\u3400-\u9fff]/.test(l.s))));
      if (goes) last[2] = big; if (fresh) { last = [l.s, i + 1, big]; paras.push(last); }
      else if (/[a-z]-$/.test(last[0]) && /^[a-z]/.test(l.s) && !/\b(self|well|ex|half|high|low|long|short|all|so)-$/i.test(last[0])) last[0] = last[0].slice(0, -1) + l.s;
      else last[0] += (han.test(last[0]) ? '' : ' ') + l.s;
      prev = l;
    }
  });
  let chapters = [];
  if (marks.length > 2) {
    const cuts = [];
    marks.forEach(([t, n], m) => { let k = cutsAt[m]; if (k === undefined) { if (marks.some((x, o) => o !== m && x[1] === n && used[o])) return; k = paras.findIndex(p => p[1] === n && flat(p[0]) && flat(t).includes(flat(p[0]).slice(0, 24))); if (k < 0) k = paras.findIndex(p => p[1] >= n); } if (k >= 0 && (!cuts.length || k > cuts.at(-1)[1])) cuts.push([t, k, cutsAt[m] !== undefined]); });
    if (cuts.length && cuts[0][1] > 0) cuts.unshift(['', 0, false]);
    chapters = cuts.map(([t, k], i) => { const part = paras.slice(k, cuts[i + 1]?.[1] ?? paras.length); return { t, h: cuts[i][2] ? 1 : 0, p: part.map(x => x[0]), n: part.map(x => x[1]) }; });
    // a part title alone on its page goes with the chapter after it
    chapters = chapters.reduceRight((o, c) => { if (c.h && c.p.length === c.h && o[0]?.h && o[0].n[0] === c.n[0]) { o[0].p.unshift(...c.p); o[0].n.unshift(...c.n); o[0].h += c.h; } else o.unshift(c); return o; }, []);
  } else {
    chapters = split(paras.map(p => [p[0], p[1], p[3] === -1]));
    chapters = chapters.reduceRight((o, c) => { if (o.length && c.p.length === 1 && c.t && /\d$/.test(c.t)) { o[0].t = c.t + ': ' + o[0].t; o[0].p.unshift(...c.p); o[0].n.unshift(...c.n); } else o.unshift(c); return o; }, []);
    if (chapters.length < 3 && count > 25) { chapters = []; for (let a = 1; a <= count; a += 10) { const part = paras.filter(p => p[1] >= a && p[1] < a + 10); if (part.length) chapters.push({ t: `#${a}–${Math.min(a + 9, count)}`, p: part.map(x => x[0]), n: part.map(x => x[1]) }); } }
  }
  return { v: 3, chapters: chapters.filter(c => c.p.length), pages: count, pdf: true };
};
let pdfLib; const openDocs = {};
window.openPdf = async id => {
  if (!pdfLib) { pdfLib = await import('./pdfjs/build/pdf.min.mjs'); pdfLib.GlobalWorkerOptions.workerSrc = new URL('./pdfjs/build/pdf.worker.min.mjs', location.href).href; }
  return openDocs[id] ??= await pdfLib.getDocument({ url: host.at.book + id, cMapUrl: new URL('./pdfjs/cmaps/', location.href).href, cMapPacked: true, standardFontDataUrl: new URL('./pdfjs/standard_fonts/', location.href).href, wasmUrl: new URL('./pdfjs/wasm/', location.href).href, isEvalSupported: false }).promise;
};
window.closePdf = id => { openDocs[id]?.destroy?.(); delete openDocs[id]; };
// one paragraph into sentences short enough to hear and highlight
window.sentences = p => {
  const out = [], short = /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|vs|etc|e\.g|i\.e|cf|al|No|Vol|Fig|Eq|pp?|ed|eds|Inc|Ltd|Co)|\b[A-Z])\.$/;
  let a = 0; const re = /[.!?…]+["'”’)\]]*(?=\s)|[。！？…]+[”’」』）]*/g; let m;
  while ((m = re.exec(p))) { const s = p.slice(a, re.lastIndex); if (short.test(s.trim()) || (/\.$/.test(s) && /^\s+[a-z]/.test(p.slice(re.lastIndex)))) continue; out.push(s); a = re.lastIndex; }
  if (p.slice(a).trim()) out.push(p.slice(a));
  return out.flatMap(s => { // very long sentences break at a comma
    const r = []; while (s.length > 420) { let k = Math.max(s.lastIndexOf(', ', 400), s.lastIndexOf('; ', 400), s.lastIndexOf('，', 400), s.lastIndexOf(' — ', 400)); if (k < 120) k = s.lastIndexOf(' ', 400); if (k < 120) k = 400; r.push(s.slice(0, k + 1)); s = s.slice(k + 1); } r.push(s); return r;
  });
};
