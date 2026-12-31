// Turns a sentence into the numbers that the voices read: English for Supertonic, Chinese for the Piper voice.
// The English clean-up rules follow kokoro-js (Apache-2.0).
// Shared by the Windows app (node) and the Android app (a web worker): `read` gives the text of a file in res/.
const g2p = read => {
let zh, zhMax = 1, ZH, EN;
const HAN = /[\u3400-\u9fff]/;
async function loadZh() {
  if (zh) return;
  ZH = JSON.parse(await read('zh-ids.json')); const m = new Map();
  for (const line of (await read('pinyin.txt')).split('\n')) { const i = line.indexOf(' '); if (i < 1) continue; const w = line.slice(0, i); m.set(w, line.slice(i + 1).trim().split(' ')); if (w.length > zhMax) zhMax = Math.min(w.length, 8); }
  zh = m;
}
const D = '零一二三四五六七八九';
function zhInt(n) {
  if (n < 10) return D[n];
  for (const [v, w] of [[1e8, '亿'], [1e4, '万'], [1000, '千'], [100, '百'], [10, '十']]) if (n >= v) {
    const q = Math.floor(n / v), r = n % v;
    return (v === 10 && q === 1 ? '' : zhInt(q)) + w + (r ? (r < v / 10 ? '零' : '') + zhInt(r) : '');
  }
}
function zhNumber(s) {
  s = s.replace(/,/g, '');
  const [a, b] = s.split('.');
  const whole = a.length > 12 ? [...a].map(c => D[c]).join('') : zhInt(+a);
  return whole + (b ? '点' + [...b].map(c => D[c]).join('') : '');
}
function zhClean(t) {
  return t.replace(/(\d{4})(?=\s*年)/g, y => [...y].map(c => D[c]).join(''))
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*[%％]/g, (_, n) => '百分之' + zhNumber(n))
    .replace(/\d[\d,]*(?:\.\d+)?/g, m => zhNumber(m.replace(/,$/, '')) + (m.endsWith(',') ? ',' : ''))
    .replace(/[，、]/g, ',').replace(/。/g, '.').replace(/！/g, '!').replace(/？/g, '?').replace(/：/g, ':').replace(/；/g, ';')
    .replace(/[《》「」『』【】“”‘’]/g, ' ').replace(/（/g, '(').replace(/）/g, ')').replace(/——?/g, '—');
}
// "hang2" is h + ang + 2, and a gap follows each syllable and each pause
const syllable = s => { const m = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?([a-z]+)([1-5])$/.exec(s); return m && ZH[m[2]] !== undefined ? [ZH[m[1] || 'Ø'], ZH[m[2]], ZH[m[3]], 0] : []; };
function zhIds(t) {
  const out = [ZH['^']];
  for (let i = 0; i < t.length;) {
    if (!HAN.test(t[i])) { if (/[.,!?:;—…]/.test(t[i])) out.push(ZH[t[i]], 0); i++; continue; }
    let n = Math.min(zhMax, t.length - i); while (n > 1 && !zh.has(t.substr(i, n))) n--;
    for (const s of zh.get(t.substr(i, n)) || []) out.push(...syllable(s)); i += n;
  }
  out.push(ZH.$); return out;
}
const year = m => {
  if (m.includes('.')) return m;
  if (m.includes(':')) { const [h, x] = m.split(':').map(Number); return x === 0 ? `${h} o'clock` : x < 10 ? `${h} oh ${x}` : `${h} ${x}`; }
  const y = parseInt(m.slice(0, 4), 10);
  if (y < 1100 || y > 2099 || y % 1000 < 10) return m;
  const a = m.slice(0, 2), b = parseInt(m.slice(2, 4), 10), s = m.endsWith('s') ? 's' : '';
  if (y % 1000 >= 100) { if (b === 0) return `${a} hundred${s}`; if (b < 10) return `${a} oh ${b}${s}`; }
  return `${a} ${b}${s}`;
};
const NAMES = { $: ['dollar', 'cent'], '£': ['pound', 'penny'], '€': ['euro', 'cent'], '₦': ['naira', 'kobo'], '¥': ['yuan', 'fen'] };
const money = m => {
  const [one, small] = NAMES[m[0]], v = m.slice(1).trim();
  if (isNaN(Number(v))) return `${v} ${one}${one === 'naira' || one === 'yuan' ? '' : 's'}`;
  const [w, c] = v.split('.'), many = one === 'naira' || one === 'yuan' ? one : one + 's';
  const base = `${w} ${w === '1' ? one : many}`;
  if (!c || !+c) return base;
  const n = parseInt(c.padEnd(2, '0').slice(0, 2), 10);
  return `${base} and ${n} ${n === 1 || /kobo|fen/.test(small) ? small : small === 'penny' ? 'pence' : small + 's'}`;
};
function enClean(t) {
  return t.replace(/\s?\[\d+(?:\s*[,–-]\s*\d+)*\]/g, '').replace(/[‘’]/g, "'").replace(/[«»“”]/g, '"').replace(/[^\S \n]/g, ' ').replace(/  +/g, ' ')
    .replace(/\bD[Rr]\.(?= [A-Z])/g, 'Doctor').replace(/\b(?:Mr\.|MR\.(?= [A-Z]))/g, 'Mister')
    .replace(/\b(?:Ms\.|MS\.(?= [A-Z]))/g, 'Miss').replace(/\b(?:Mrs\.|MRS\.(?= [A-Z]))/g, 'Mrs')
    .replace(/\be\.g\.,?/gi, 'for example,').replace(/\bi\.e\.,?/gi, 'that is,').replace(/\bet al\b\.?/g, 'and others').replace(/\betc\.(?! [A-Z])/gi, 'etc')
    .replace(/(?<=\d),(?=\d{3})/g, '').replace(/(\d)\s*%/g, '$1 percent').replace(/\s&\s/g, ' and ')
    .replace(/[$£€₦¥]\s?\d+(?:\.\d+)?(?: hundred| thousand| (?:[bm]|tr)illion)*/gi, money)
    .replace(/\d*\.\d+|\b\d{4}s?\b(?! (?:dollars?|pounds?|euros?|naira|yuan|percent)\b)|(?<!:)\b(?:[1-9]|1[0-2]):[0-5]\d\b(?!:)/g, year)
    .replace(/\d*\.\d+/g, m => { const [a, b] = m.split('.'); return `${a || 0} point ${b.split('').join(' ')}`; })
    .replace(/(?<=\d)[-–](?=\d)/g, ' to ').replace(/\b(?:[A-Za-z]\.){2,}(\s+[A-Z])?/g, (m, n) => m.slice(0, n ? -n.length : undefined).replace(/\./g, ' ').trim().toUpperCase() + (n || '')).replace(/\(/g, ', ').replace(/\)(?=[.,;:!?])/g, '').replace(/\)/g, ', ').replace(/[\[\]{}*_#|<>^~=\\]/g, ' ').trim();
}
// numbers as words, so that the voice never has to guess
const ONE = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TEN = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const enInt = n => n < 20 ? ONE[n] : n < 100 ? TEN[n / 10 | 0] + (n % 10 ? '-' + ONE[n % 10] : '') : n < 1000 ? ONE[n / 100 | 0] + ' hundred' + (n % 100 ? ' ' + enInt(n % 100) : '') : (() => { for (const [v, w] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= v) return enInt(Math.floor(n / v)) + ' ' + w + (n % v ? ' ' + enInt(n % v) : ''); })();
const NTH = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' }, last = (w, f) => w.replace(/[a-z]+$/, f);
const enNumbers = t => t.replace(/\b(?:[A-Z][A-Z'’]+|[AI])(?:[ ,]+(?:[A-Z][A-Z'’]+|[AI])\b){2,}/g, m => m[0] + m.slice(1).toLowerCase().replace(/\bi\b/g, 'I')).replace(/(\d+)(st|nd|rd|th|s)?(?![\d])/g, (m, d, e) => { if (d.length > 14 || (d.length > 1 && d[0] === '0')) return [...d].map(x => ONE[x]).join(' ') + (e || ''); const w = enInt(+d); return !e ? w : e === 's' ? last(w, x => /y$/.test(x) ? x.slice(0, -1) + 'ies' : x + (/x$/.test(x) ? 'es' : 's')) : last(w, x => NTH[x] || (/y$/.test(x) ? x.slice(0, -1) + 'ieth' : x + 'th')); });
async function enIds(t) {
  EN ??= JSON.parse(await read('en-ids.json'));
  t = t.normalize('NFKD').replace(/[–‑—]/g, ' - ').replace(/[´`]/g, "'").replace(/…/g, '...').replace(/\//g, ' ').replace(/@/g, ' at ').replace(/ ([,.!?;:'])/g, '$1').replace(/""+/g, '"').replace(/\s+/g, ' ').trim();
  if (!/[\p{L}\p{N}]/u.test(t)) return null; if (!/[.!?;:,'")\]]$/.test(t)) t += '.';
  return [...`<en>${t}</en>`].map(c => EN[c]).filter(x => x !== undefined);
}
// the English voice reads best up to about 300 letters at once: cut long text at a pause
function short(t) { const out = []; while (t.length > 300) { let k = Math.max(...[', ', '; ', ': ', '. ', ' — '].map(x => t.lastIndexOf(x, 280))); if (k < 80) k = t.lastIndexOf(' ', 280); if (k < 80) k = 280; out.push(t.slice(0, k + 1)); t = t.slice(k + 1); } out.push(t); return out; }
const pieces = async text => {
  const out = [], en = async t => { for (const s of short(enNumbers(enClean(t)))) { const ids = await enIds(s); if (ids) out.push({ l: 'en', ids }); } };
  if (!HAN.test(text)) { await en(text); return out; }
  await loadZh();
  for (const p of zhClean(text).split(/([A-Za-z][A-Za-z' .-]*[A-Za-z]|[A-Za-z])/)) { if (/^[A-Za-z]/.test(p)) await en(p); else if (HAN.test(p)) out.push({ l: 'zh', ids: zhIds(p) }); }
  return out;
};
return { pieces, enText: t => enNumbers(enClean(t)) };
};
if (typeof module !== 'undefined') module.exports = g2p; else globalThis.g2p = g2p;
