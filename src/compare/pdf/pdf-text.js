/* ---- reading the text of a PDF (pdf.js, bundled in the page: nothing is downloaded) ---- */
// pdf.js ships as ES modules; the page keeps both files as text (<script type="text/plain">) and loads them
// from blob: URLs only when a PDF is compared, so the rest of the page starts as fast as before
let PDF_LIB = null;
function pdfLib() {
  if (PDF_LIB) return PDF_LIB;
  PDF_LIB = (async () => {
    const url = id => { const el = document.getElementById(id); if (!el) throw new Error('The PDF reader is missing from this page.'); return URL.createObjectURL(new Blob([el.textContent], { type: 'text/javascript' })); };
    const lib = await import(url('pdfjs-lib'));
    lib.GlobalWorkerOptions.workerSrc = url('pdfjs-worker');
    return lib;
  })();
  PDF_LIB.catch(() => { PDF_LIB = null; });
  return PDF_LIB;
}
// ligatures typeset as one glyph; TeX's \Delta comes out as ∆ (U+2206 increment), which is Δ (U+0394) in MDPI XML
const PDF_LIG = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st', '∆': 'Δ' };
// spacing accents → combining marks
const PDF_ACC = { 'ˇ': '\u030C', '´': '\u0301', '`': '\u0300', '¨': '\u0308', '˜': '\u0303', 'ˆ': '\u0302', '˘': '\u0306', '˙': '\u0307', '¯': '\u0304', '˚': '\u030A', '˝': '\u030B' };
const PDF_IT = /ital|oblique|slant|[-,]it\b|[-,]bi\b|cmmi|cmti|cmsl|cmbxti|mathit/i;
const PDF_BD = /bold|black|heavy|semibold|demi|[-,]bd\b|cmbx|-b$|medi(?:um)?\b/i;
const PDF_MATH = /^(?:cm(?:mi|sy|ex|r|bsy|mib)\d*|msbm|msam|eufm|rsfs|stix.*math|.*math.*|symbol|mtsy|mtex|mt2|mt extra|euclid.*)$/i;
// every text item of every page, with its font name, size and position (y up, from the bottom of the page)
async function pdfReadItems(buf, onPage) {
  const lib = await pdfLib();
  const task = lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, fontExtraProperties: true, useSystemFonts: false, enableXfa: false, stopAtErrors: false, verbosity: 0 });
  const doc = await task.promise;
  const pages = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      if (onPage) onPage(n, doc.numPages);
      const page = await doc.getPage(n);
      const [vx0, vy0, vx1, vy1] = page.view;
      const tc = await page.getTextContent();
      // the font objects (and their real names, e.g. “URWPalladioL-Ital”) exist once the page's operators are read
      try { await page.getOperatorList(); } catch (e) { /* names unknown: no italic/bold */ }
      const fonts = new Map();
      const fname = id => { if (!fonts.has(id)) { let nm = ''; try { const f = page.commonObjs.has(id) ? page.commonObjs.get(id) : null; nm = (f && (f.name || f.loadedName)) || ''; } catch (e) { nm = ''; } fonts.set(id, nm.replace(/^[A-Z]{6}\+/, '')); } return fonts.get(id); };
      const items = [];
      for (const it of tc.items) {
        if (typeof it.str !== 'string') continue;
        const [a, b, c, d, e, f] = it.transform;
        // turned text (axis titles in charts, a rotated table) is not running text
        if (Math.abs(b) > 0.05 * Math.abs(a) || Math.abs(c) > 0.05 * Math.abs(d) || a <= 0 || d <= 0) continue;
        const font = fname(it.fontName);
        items.push({ s: it.str, x: e - vx0, y: f - vy0, w: it.width, size: Math.abs(d), font, it: PDF_IT.test(font), b: PDF_BD.test(font), math: PDF_MATH.test(font) });
      }
      pages.push({ n, w: vx1 - vx0, h: vy1 - vy0, items });
      page.cleanup();
    }
  } finally { await task.destroy(); }
  return pages;
}
// items → lines: a new line where the baseline moves by more than half the text size, unless the item is a
// smaller raised or lowered one (a superscript or subscript of the same line)
function pdfLines(page) {
  const lines = []; let L = null;
  const close = () => { if (L && L.items.length) lines.push(L); L = null; };
  for (const it of page.items) {
    if (!it.s) continue;
    if (L) {
      const dy = it.y - L.y;
      const small = it.size < L.size * 0.86, big = L.size < it.size * 0.86;
      const same = Math.abs(dy) < 0.35 * Math.max(it.size, L.size) || (small && Math.abs(dy) < 0.7 * L.size) || (big && Math.abs(dy) < 0.7 * it.size);
      const back = it.x < L.x1 - Math.max(it.size, L.size) * 2;
      if (!same || (back && Math.abs(dy) > 0.1)) close();
    }
    if (!L) L = { items: [], y: it.y, size: it.size, x0: it.x, x1: it.x + it.w, page: page.n };
    // the line's baseline and size follow its main text, not a leading superscript
    if (it.size > L.size * 1.16 && it.s.trim()) { L.y = it.y; L.size = it.size; }
    L.items.push(it); L.x0 = Math.min(L.x0, it.x); L.x1 = Math.max(L.x1, it.x + it.w);
  }
  close();
  // main size and baseline: the text that covers the most width
  lines.forEach(l => {
    const by = new Map(); l.items.forEach(it => { if (!it.s.trim()) return; const k = Math.round(it.size * 4) + '|' + Math.round(it.y * 2); by.set(k, (by.get(k) || 0) + it.w + 0.01); });
    let best = null, bw = -1; by.forEach((w, k) => { if (w > bw) { bw = w; best = k; } });
    if (best) { const [s, y] = best.split('|').map(Number); l.size = s / 4; l.y = y / 2; }
    l.text = l.items.map(i => i.s).join('');
  });
  return lines;
}
// page furniture that is not article text: running headers and footers, page numbers, line numbers and,
// on the first page, the narrow column beside the abstract (editor, dates, citation, copyright)
function pdfLayout(pages) {
  const all = pages.map(pdfLines);
  const norm = t => t.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
  const edge = (l, p) => l.y > p.h * 0.91 || l.y < p.h * 0.075;
  const seen = new Map(); all.forEach((ls, k) => ls.forEach(l => { if (!edge(l, pages[k])) return; const t = norm(l.text); if (!t) return; if (!seen.has(t)) seen.set(t, new Set()); seen.get(t).add(k); }));
  const kept = [], side = [], dropped = [];
  all.forEach((ls, k) => {
    const p = pages[k];
    // line numbers: lone numbers in the margin, left (or right) of where the text lines start (end)
    const starts = new Map(); ls.forEach(l => { if (l.text.trim().length >= 40) { const x = Math.round(l.x0 / 2) * 2; starts.set(x, (starts.get(x) || 0) + 1); } });
    let bodyL = null, bc = 0; starts.forEach((c, x) => { if (c > bc) { bc = c; bodyL = x; } });
    const ends = ls.filter(l => l.text.trim().length >= 40).map(l => l.x1).sort((a, b) => a - b); const bodyR = ends.length ? ends[Math.floor(ends.length * 0.9)] : p.w;
    const isNum = it => /^\s*\d{1,4}\s*$/.test(it.s) && bodyL != null && (it.x + it.w < bodyL - 4 || it.x > bodyR + 4);
    const nNum = ls.reduce((a, l) => a + l.items.filter(isNum).length, 0);
    ls.forEach(l => {
      if (nNum >= 5) { const keep = l.items.filter(it => !isNum(it)); if (keep.length !== l.items.length) { l.items = keep; l.text = keep.map(i => i.s).join(''); if (!l.text.trim()) return; l.x0 = Math.min(...keep.map(i => i.x)); } }
      const t = l.text.trim(); if (!t) return;
      if (edge(l, p) && ((seen.get(norm(t)) || new Set()).size >= 2 || /\b\d+\s+of\s+\d+\s*$/.test(t) || /^\d{1,4}$/.test(t) || /doi\.org\/10\./i.test(t) || /^\S[^,]*\s\d{4},\s*\d+,\s*\S+/.test(t))) { dropped.push(l); return; }
      if (k === 0 && l.x1 < p.w * 0.3 && l.size <= 8.6) { side.push(l); return; }
      kept.push(l);
    });
  });
  return { lines: kept, side, dropped };
}
// lines → paragraphs (blocks) → one character stream like the Word side's: { ch, i, b, sup, sub, math, P, pos, line }
// A word broken at the end of a line (“manage-⏎ment”) is joined; the hyphen stays only when the XML writes the word with one.
function pdfStream(lines, hasWord) {
  const S = [], blocks = [];
  const mainSize = (() => { const c = new Map(); lines.forEach(l => { const k = Math.round(l.size * 2) / 2; c.set(k, (c.get(k) || 0) + l.text.length); }); let b = 10, n = -1; c.forEach((v, k) => { if (v > n) { n = v; b = k; } }); return b; })();
  const right = new Map(); lines.forEach(l => { if (Math.abs(l.size - mainSize) < 1) right.set(l.page, Math.max(right.get(l.page) || 0, l.x1)); });
  let P = null, prev = null;
  const newBlock = l => { P = { text: '', page: l.page, idx: blocks.length, lines: [], size: l.size }; blocks.push(P); S.push({ blk: true }); };
  const put = (ch, a, l) => {
    // an accent set as its own glyph before the letter (TeX: ˇc, ´c) is one accented letter (č, ć)
    const last = S[S.length - 1];
    if (last && last.P === P && PDF_ACC[last.ch] && /\p{L}/u.test(ch)) { const cc = (ch + PDF_ACC[last.ch]).normalize('NFC'); if ([...cc].length === 1) { S.pop(); P.text = P.text.slice(0, -last.ch.length); ch = cc; } }
    const c = { ch, i: !!a.i, b: !!a.b, sup: !!a.sup, sub: !!a.sub, math: !!a.math, P, pos: P.text.length, line: l }; P.text += ch; S.push(c); return c;
  };
  lines.forEach(l => {
    let cont = false;
    if (prev && P) {
      const sz = Math.max(l.size, prev.size), R = right.get(prev.page) || prev.x1;
      const samePage = l.page === prev.page;
      const gap = samePage ? prev.y - l.y : null;
      const full = prev.x1 > R - 3 * sz;
      if (samePage) cont = gap > 0 && gap < 1.75 * sz && Math.abs(l.size - prev.size) < 0.8 && full && !(l.x0 > prev.x0 + 0.7 * sz && l.x0 < prev.x0 + 4 * sz);
      else cont = full && Math.abs(l.size - prev.size) < 0.8 && Math.abs(l.x0 - prev.x0) < 0.7 * sz;
      // a centred or ragged line followed by one that starts at the same place (references, captions) stays in the block too
      if (!cont && samePage && gap > 0 && gap < 1.5 * sz && Math.abs(l.size - prev.size) < 0.5 && Math.abs(l.x0 - prev.x0) < 2 && prev.x1 > R - 3 * sz) cont = true;
    }
    if (!cont) newBlock(l);
    else {
      // join with the line before: a hyphen at its end is a line-break hyphen unless the XML has the hyphenated word
      // more often than the joined one (capitals after it too: “DI-⏎COM”, “Cycle-⏎GAN”, “FUJI-⏎FILM”; the XML has
      // “CycleGAN” 40 times and the keyword “Cycle-GAN” once, jimaging-4699340)
      const t = P.text; const m = t.match(/([\p{L}]+)-$/u); const nx = (l.text.trim().match(/^[\p{L}]+/u) || [''])[0];
      if (m && nx && hasWord((m[1] + nx).toLowerCase()) > hasWord((m[1] + '-' + nx).toLowerCase())) {
        // drop the hyphen already written
        S.pop(); P.text = P.text.slice(0, -1);
      } else if (!/[-–—/]$/.test(t) || /\s-$/.test(t)) put(' ', {}, l);
    }
    P.lines.push(l);
    let lastEnd = null;
    l.items.forEach(it => {
      const s = it.s; if (!s) return;
      if (lastEnd != null && it.x - lastEnd > 0.12 * l.size && !/\s$/.test(P.text) && !/^\s/.test(s)) put(' ', {}, l);
      const sup = it.size < l.size * 0.9 && it.y - l.y > 0.12 * l.size, sub = it.size < l.size * 0.9 && l.y - it.y > 0.06 * l.size;
      for (const ch0 of s) { const ch = PDF_LIG[ch0] || ch0; for (const ch1 of ch) put(ch1, { i: it.it, b: it.b, math: it.math, sup, sub }, l); }
      lastEnd = it.x + it.w;
    });
    prev = l;
  });
  return { S, blocks, mainSize };
}
