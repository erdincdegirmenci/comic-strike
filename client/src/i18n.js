// ======================================================================
// Dil desteği (Türkçe / English)
//
// Oyundaki yazılar kodda tek dilde yazılı (çoğu Türkçe, bazıları İngilizce). Seçilen dile göre çevirmek
// için her yazıyı tek tek t() ile sarmak yerine, sayfaya giren her metin düğümü (ve placeholder/title)
// bir MutationObserver ile yakalanıp sözlükten çevrilir. Böylece HTML, menü, HUD, bildirim ve sunucudan
// gelen yazılar (oda dolu, ödüller…) aynı yoldan geçer. Canvas'a çizilen yazılar (efekt baloncukları,
// işaretler, afişler) çizilirken t() ile çevrilir.
//
// Çeviri sırası: 1) tam eşleşme  2) sayılar # yapılarak eşleşme (sayılar sırayla geri konur)
// 3) isim içeren kalıplar (regex)  4) " · " ile ayrılmış parçaları tek tek çevirme.
// ======================================================================

import { TR_EN, TR_EN_NUM, TR_EN_RE, EN_TR, EN_TR_NUM, EN_TR_RE, setTr } from './i18n_strings.js';

const KEY = 'comic-strike-lang';
let lang = 'tr';
const cache = new Map();
const listeners = new Set();

export function detectLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'tr' || saved === 'en') return saved;
  } catch {
    /* gizli sekme */
  }
  return (navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export function getLang() {
  return lang;
}

const LETTER = /[A-Za-zÇĞİÖŞÜçğıöşü]/;
const NUM = /\d+(?:\.\d+)?/g;

// Tekil/çoğul: "{s}" ya da "{tekil|çoğul}" kendinden önceki ilk sayıya göre seçilir ("1 kill", "3 kills")
function plural(out) {
  return out.replace(/(\d+(?:\.\d+)?)([^{\d]*?)\{([^}|]*)(?:\|([^}]*))?\}/g, (m, n, mid, a, b) => {
    const one = Number(n) === 1;
    if (b === undefined) return n + mid + (one ? '' : a); // {s}
    return n + mid + (one ? a : b); // {tekil|çoğul}
  });
}

function lookup(s, exact, num, re) {
  const e = exact[s];
  if (e !== undefined) return e;
  if (/\d/.test(s)) {
    const nums = s.match(NUM);
    const key = s.replace(NUM, '#');
    const n = num[key];
    if (n !== undefined) {
      let i = 0;
      return plural(n.replace(/#/g, () => nums[i++] ?? '#'));
    }
  }
  for (const [rx, out] of re) {
    if (rx.test(s)) return s.replace(rx, out);
  }
  if (s.includes(' · ')) {
    const parts = s.split(' · ');
    const tr = parts.map((p) => (p ? translateCore(p) : p));
    if (tr.some((p, i) => p !== parts[i])) return tr.join(' · ');
  }
  return null;
}

function translateCore(s) {
  if (!LETTER.test(s)) return s;
  const c = cache.get(s);
  if (c !== undefined) return c;
  const out = (lang === 'en' ? lookup(s, TR_EN, TR_EN_NUM, TR_EN_RE) : lookup(s, EN_TR, EN_TR_NUM, EN_TR_RE)) ?? s;
  if (cache.size > 4000) cache.clear();
  cache.set(s, out);
  return out;
}

setTr((s) => translateCore(s));

/** Bir yazıyı seçili dile çevir (baştaki/sondaki boşluklar korunur) */
export function t(text) {
  if (text == null) return text;
  const s = String(text);
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  if (!m[2]) return s;
  return m[1] + translateCore(m[2]) + m[3];
}

// ---------------- DOM çevirisi ----------------

const textSrc = new WeakMap(); // metin düğümü -> { src: özgün yazı, out: son yazdığımız }
const attrSrc = new WeakMap(); // eleman -> { [attr]: { src, out } }
const ATTRS = ['placeholder', 'title'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA']);

function doText(node) {
  const p = node.parentNode;
  if (!p || SKIP.has(p.nodeName) || p.closest?.('[data-no-i18n]')) return;
  const cur = node.nodeValue;
  let rec = textSrc.get(node);
  if (!rec || cur !== rec.out) {
    rec = { src: cur, out: cur };
    textSrc.set(node, rec);
  }
  const out = t(rec.src);
  rec.out = out;
  if (out !== cur) node.nodeValue = out;
}

function doAttrs(el) {
  if (el.closest?.('[data-no-i18n]')) return;
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const cur = el.getAttribute(a);
    let all = attrSrc.get(el);
    if (!all) attrSrc.set(el, (all = {}));
    let rec = all[a];
    if (!rec || cur !== rec.out) rec = all[a] = { src: cur, out: cur };
    const out = t(rec.src);
    rec.out = out;
    if (out !== cur) el.setAttribute(a, out);
  }
}

function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1 || SKIP.has(root.nodeName)) return;
  doAttrs(root);
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = it.nextNode();
  while (n) {
    if (n.nodeType === 3) doText(n);
    else doAttrs(n);
    n = it.nextNode();
  }
}

let observer = null;

export function initI18n(l) {
  lang = l === 'en' ? 'en' : 'tr';
  document.documentElement.lang = lang;
  walk(document.body);
  document.title = t(document.title);
  observer = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttrs(m.target);
      else for (const n of m.addedNodes) walk(n);
    }
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });
}

/** Dili değiştir: sayfadaki tüm yazılar özgünlerinden yeniden çevrilir */
export function setLang(l) {
  l = l === 'en' ? 'en' : 'tr';
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* gizli sekme */
  }
  if (l === lang) return;
  lang = l;
  cache.clear();
  document.documentElement.lang = lang;
  walk(document.body);
  for (const f of listeners) f(lang);
}

export function onLangChange(f) {
  listeners.add(f);
}
