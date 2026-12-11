/* ---- XML ↔ PDF: the JATS XML must say what the typeset PDF says ---- */
// math operator names typeset upright in the text font, and end-of-proof boxes
const PDF_MATHWORD = /^(?:sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|coth|arcsin|arccos|arctan|exp|log|ln|lg|lim|liminf|limsup|sup|inf|max|min|argmax|argmin|det|dim|ker|deg|gcd|mod|diag|tr|trace|rank|span|sgn|sign|Pr|Var|Cov|Proj|Re|Im|grad|div|curl|erf|erfc)$/;
const PDF_QED = /^[□■∎◻◼▢]$/;
// The PDF is the reference, as Word is in XML ↔ Word: every message says what to change in the XML.
// What a PDF cannot tell reliably is left out: spaces (glyphs are placed, not typed), equations (their
// layout is drawn), text inside figures, and the order of table cells (compared as a set of words).
async function comparePdf(pdfBuf, xmlText, opts = {}) {
  const { doc: X, lineOf, repairs } = xParse(typeof xmlText === 'string' ? xmlText : new TextDecoder().decode(xmlText), 'en');
  const art = X.documentElement;
  if (!art || art.localName !== 'article') throw new Error('This XML is not JATS (no <article> element)');
  const front = xFirst(art, 'front'), body = xFirst(art, 'body'), back = xFirst(art, 'back');
  const meta = xFirst(front, 'article-meta');
  const xlineOf = el => { for (let e = el; e && e.nodeType === 1; e = e.parentNode) { const l = lineOf.get(e); if (l) return l; } return null; };
  const clip = s => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > 180 ? s.slice(0, 177) + '…' : s; };
  const items = [];
  const stat = { pages: 0, tok: 0, same: 0, floats: 0, floatsFound: 0, refs: 0, refsFound: 0 };

  /* --- 1. the XML, in the order the PDF prints it --- */
  const XS = [];
  const zone = (z, extra) => xSt0({ zone: z, ...(extra || {}) });
  // <fn> is left out by xStream (X_SKIP): footnotes, table footers and the publisher's note are streamed child by child
  const streamFn = (el, out, st) => { for (let c = el.firstChild; c; c = c.nextSibling) { if (c.nodeType === 1 && /^(fn|fn-group)$/.test(c.localName)) { out.push({ blk: true }); streamFn(c, out, st); out.push({ blk: true }); } else xStream(c, out, st); } };
  const run = (el, z, extra) => { if (!el) return; if (/^(fn|fn-group|table-wrap-foot)$/.test(el.localName)) streamFn(el, XS, zone(z, extra)); else xStream(el, XS, zone(z, extra)); };
  const brk = () => XS.push({ blk: true });
  if (meta) {
    const tg = xFirst(meta, 'title-group');
    if (tg) { brk(); run(xFirst(tg, 'article-title'), 'front', { nofmt: true }); brk(); }
    // authors: “Given Surname 1, …”; the joining words and affiliation numbers are not compared (loose)
    xDesc(meta, 'contrib').filter(c => (c.getAttribute('contrib-type') || 'author') === 'author').forEach((c, j) => {
      const st = zone('front', { nofmt: true, loose: true });
      if (j) xSynth(', ', XS, st.ctx, c);
      const nm = xFirst(c, 'name') || xFirst(c, 'string-name'), col = xFirst(c, 'collab');
      if (nm) { const g = xFirst(nm, 'given-names'), s = xFirst(nm, 'surname'); if (g) { xStream(g, XS, st); xSynth(' ', XS, st.ctx, nm); } if (s) xStream(s, XS, st); }
      else if (col) xStream(col, XS, st);
      xEls(c, 'xref').forEach(x => { xSynth(' ', XS, st.ctx, x); xStream(x, XS, { ...st, sup: true }); });
    });
    brk();
    xDesc(meta, 'aff').forEach(a => { brk(); run(a, 'front', { nofmt: true }); brk(); });
    const an = xFirst(meta, 'author-notes'); if (an) for (const c of an.children) { brk(); run(c, 'front', { nofmt: true }); brk(); }
    xEls(meta, 'abstract').forEach(a => { brk(); run(a, 'abstract'); brk(); });
    xEls(meta, 'kwd-group').forEach(kg => { brk(); xEls(kg, 'kwd').forEach((k, j) => { const st = zone('front', { nofmt: true }); if (j) xSynth('; ', XS, st.ctx, k); xStream(k, XS, st); }); brk(); });
  }
  if (body) for (const c of body.children) { if (c.localName === 'sec' && c.getAttribute('sec-type') === 'display-objects') continue; brk(); run(c, 'body'); brk(); }
  // back matter in its own order; references and funding are compared on their own below
  const xRefs = back ? xDesc(back, 'ref') : [];
  const isFunding = c => /funding/i.test(c.getAttribute('notes-type') || c.getAttribute('sec-type') || c.getAttribute('fn-type') || '') || /^\s*funding\b/i.test((xFirst(c, 'title') || {}).textContent || '');
  if (back) for (const c of back.children) {
    const ln = c.localName;
    if (ln === 'ref-list' || (ln === 'sec' && c.getAttribute('sec-type') === 'display-objects')) continue;
    if (isFunding(c)) continue;
    brk(); run(c, 'back'); brk();
  }
  // the Funding text: the back-matter Funding section, else <funding-statement> (jimaging-4699340: cut short in the XML)
  // Only the text is compared, not funders or award ids (Both, 2026-11-28; the statement itself, Both 2026-12-09)
  const XF = [];
  { const fs = back ? [...back.children].filter(isFunding) : [];
    const els = fs.length ? fs : meta ? xDesc(meta, 'funding-statement') : [];
    els.forEach(el => { XF.push({ blk: true }); for (let c = el.firstChild; c; c = c.nextSibling) { if (c.nodeType === 1 && c.localName === 'title') continue; xStream(c, XF, xSt0({ zone: 'back' })); } XF.push({ blk: true }); }); }
  // equations: a display equation is not compared (its PDF lines are drawn); an inline one is compared as its plain characters
  const XM = [];
  for (let k = 0; k < XS.length; k++) {
    const c = XS[k];
    if (!c.atom) { XM.push(c); continue; }
    if (c.disp) { const lab = xFirst(c.el, 'label'); while (k + 1 < XS.length && !XS[k + 1].blk && !XS[k + 1].atom && XS[k + 1].el && lab && (XS[k + 1].el === lab || lab.contains(XS[k + 1].el))) k++; XM.push({ blk: true }); continue; }
    (c.lin || []).forEach(x => { if (x.mk || !x.c) return; for (const ch of String(x.c)) XM.push({ ch, i: !!x.it, b: !!x.b, sup: false, sub: false, ctx: { zone: 'body', math: true }, el: c.el, math: true }); });
  }
  // the words of the XML, for joining words broken at a line end
  const vocab = new Map(); const vAdd = w => { w = w.toLowerCase(); vocab.set(w, (vocab.get(w) || 0) + 1); }; { let w = ''; const add = () => { if (w) vAdd(w); w = ''; }; const all = XM.concat(XF.filter(c => !c.atom)); X.querySelectorAll('fig, table-wrap, ref').forEach(e => { for (const m of (e.textContent.match(/[\p{L}][\p{L}-]*[\p{L}]|[\p{L}]/gu) || [])) vAdd(m); }); all.forEach(c => { if (c.blk || !c.ch) { add(); return; } if (/[\p{L}-]/u.test(c.ch)) w += c.ch; else add(); }); add(); }
  // figures and tables with a label, compared where the PDF places them
  const xFloats = [];
  X.querySelectorAll('fig, table-wrap').forEach(f => {
    const lab = xFirst(f, 'label'); if (!lab || !lab.textContent.trim()) return;
    const m = lab.textContent.trim().match(/^(Figure|Table|Scheme|Chart|Box|Algorithm|Graph|Map|Diagram|Image|Photo|Plate)\s*([A-Z]?\d+[A-Za-z]?(?:\.\d+)?)/i); if (!m) return;
    const S = []; const st = xSt0({ zone: 'cap' });
    xStream(lab, S, { ...st, ctx: { ...st.ctx, lab: true } }); xSynth('. ', S, { ...st.ctx, lab: true }, lab);
    const cap = xFirst(f, 'caption'); if (cap) xStream(cap, S, st);
    const capEnd = S.length;
    if (f.localName === 'table-wrap') {
      xDesc(f, 'table').forEach(t => xStream(t, S, xSt0({ zone: 'cell' })));
      const ft = xFirst(f, 'table-wrap-foot'); if (ft) { S.push({ blk: true }); streamFn(ft, S, xSt0({ zone: 'cell' })); }
    }
    // equations as their characters, in the caption's or the table's zone
    const flat = []; let capEndF = 0;
    S.forEach((c, k) => {
      if (k === capEnd) capEndF = flat.length;
      if (!c.atom) { flat.push(c); return; }
      if (c.disp) return;
      const z = k < capEnd ? 'cap' : 'cell';
      (c.lin || []).forEach(x => { if (!x.mk && x.c) for (const ch of String(x.c)) flat.push({ ch, i: !!x.it, ctx: { zone: z, math: true }, el: c.el, math: true }); });
    });
    if (capEnd >= S.length) capEndF = flat.length;
    xFloats.push({ el: f, kind: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), num: m[2], name: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + ' ' + m[2], S: flat, capEnd: capEndF, table: f.localName === 'table-wrap' });
  });
  stat.floats = xFloats.length; stat.refs = xRefs.length;

  /* --- 2. the PDF --- */
  const pages = await pdfReadItems(pdfBuf, opts.onPage);
  stat.pages = pages.length;
  if (!pages.some(p => p.items.some(i => i.s.trim()))) throw new Error('This PDF has no text layer (a scan?). Only PDFs with text can be compared.');
  const lay = pdfLayout(pages);
  const hasWord = w => vocab.get(w) || 0;
  const { S: PS, blocks: PB, mainSize } = pdfStream(lay.lines, hasWord);
  const bodyFont = (() => { const c = new Map(); lay.lines.forEach(l => l.items.forEach(it => { if (Math.abs(it.size - mainSize) < 1) c.set(it.font, (c.get(it.font) || 0) + it.s.length); })); let b = '', n = -1; c.forEach((v, k) => { if (v > n) { n = v; b = k; } }); return b.replace(/[-,].*$/, ''); })();
  // zones of the PDF: the reference list, and the Funding paragraph (compared on its own)
  let refHead = -1; PB.forEach((P, k) => { if (/^\s*(\d+\.?\s*)?(References|Reference List|Bibliography|Literature Cited)\s*$/i.test(P.text)) refHead = k; });
  let refEnd = PB.length; if (refHead >= 0) for (let k = refHead + 1; k < PB.length; k++) if (/^\s*(Disclaimer\/Publisher[’']s Note|Publisher[’']s Note|Disclaimer)\b/i.test(PB[k].text)) { refEnd = k; break; }
  const skipP = new Set(PB.filter(P => /^\s*Funding\s*:/i.test(P.text)));
  const AS = [], RS = [], FS = [];
  { let k = -1; PS.forEach(c => { if (c.blk) { k++; } const P = c.blk ? PB[k] : c.P; if (!P) return; if (skipP.has(P)) { FS.push(c); return; } if (refHead >= 0 && P.idx > refHead && P.idx < refEnd) RS.push(c); else if (P.idx !== refHead || refHead < 0) AS.push(c); }); }

  /* --- 3. compare --- */
  const FOLD = { 'µ': 'μ', 'Ω': 'Ω', 'K': 'K', 'Å': 'Å', ' ': ' ', '‐': '-', '‑': '-', 'ϵ': 'ε' };
  const fold = k => k.normalize('NFC').replace(/[µΩKÅ‐‑ϵ]/g, ch => FOLD[ch] || ch);
  const tokenize = S => xTokenize(S).map(t => { t.f = fold(t.k); return t; });
  const tokP = t => t.chars[0] && t.chars[0].P;
  const isMath = t => t.chars.some(c => c.math || (c.ctx && c.ctx.math));
  const dRange = T => { const cs = T.flatMap(t => t.chars).filter(c => c.P === tokP(T[0])); return cs.length ? [cs[0].pos, cs[cs.length - 1].pos + 1] : [0, 1]; };
  const tokText = T => T.map((t, k) => (k && t.sp ? ' ' : '') + t.t).join('');
  const tokXel = t => (t.chars.find(c => c.el) || {}).el;
  const pageOf = t => (tokP(t) || {}).page;
  const push = it => { if (it.P) items.push(it); };
  const LBL = /^(Section|Figure|Table|Equation|Scheme|Appendix|Algorithm|Chart|Box|Video|Eq)$/;
  const inXref = t => { const el = t.chars[0] && t.chars[0].el; return !!(el && el.closest && el.closest('xref')); };
  const HEADS = new Set(['abstract', 'keywords', 'article', 'review', 'communication', 'editorial', 'highlights', 'references', ':', 'correspondence']);
  const REF_NOISE = new Set(['ed', 'eds', 'in', 'pp', 'p', 'vol', 'available', 'online', 'accessed', 'on', 'https', 'http', 'doi', 'org', 'dx', 'crossref', 'pubmed', 'google', 'scholar', 'green', 'version', 'pmc', 'cas', 'scopus']);
  const anyIt = AS.some(c => c.i && !c.math), anyB = AS.some(c => c.b);

  // diff PDF tokens A against XML tokens B; returns the ops and the hunks
  function diff(A, B) {
    const ops = xDiffKeys(A.map(t => t.f), B.map(t => t.f));
    const hunks = []; let D = [], I = [], prevA = null, prevB = null;
    const flush = (nextA, nextB) => { if (D.length || I.length) hunks.push({ D, I, prevA, nextA, prevB, nextB }); D = []; I = []; };
    ops.forEach(op => { if (op[0] === '=') { flush(A[op[1]], B[op[2]]); prevA = A[op[1]]; prevB = B[op[2]]; } else if (op[0] === '-') D.push(A[op[1]]); else I.push(B[op[2]]); });
    flush(null, null);
    return { ops, hunks };
  }
  // formatting of the words both sides share
  function fmtPass(A, B, ops, o = {}) {
    let run = null;
    const flushRun = () => { if (!run) return; push({ kind: 'xfmt', P: run.P, s: run.s, e: run.e, text: run.P.text, from: run.P.text.slice(run.s, run.e), sig: run.sig, xline: run.xline, page: run.P.page, where: o.where }); run = null; };
    ops.forEach(op => {
      if (op[0] !== '=') return;
      const a = A[op[1]], b = B[op[2]]; const n = Math.min(a.chars.length, b.chars.length);
      for (let k = 0; k < n; k++) {
        const ca = a.chars[k], cb = b.chars[k]; const ctx = cb.ctx || {};
        if (ctx.nofmt || ctx.lab || ctx.title || cb.syn || ctx.math || cb.math || ca.math || ctx.ref) continue;
        const ld = /[\p{L}\p{N}]/u.test(ca.ch); const d = [];
        if (ld && anyIt && /\p{L}/u.test(ca.ch) && !ctx.ignI && !!ca.i !== !!cb.i) d.push(ca.i ? 'i+' : 'i-');
        if (ld && anyB && !ctx.ignB && !ctx.title && !!ca.b !== !!cb.b) d.push(ca.b ? 'b+' : 'b-');
        if (ld) { const av = ca.sup ? 'sup' : ca.sub ? 'sub' : 'base', bv = cb.sup ? 'sup' : cb.sub ? 'sub' : 'base'; if (av !== bv) d.push('v:' + av + '>' + bv); }
        if (!d.length) { if (run && run.P === ca.P && ca.pos > run.e + 1) flushRun(); continue; }
        const sig = d.join(',');
        if (run && run.P === ca.P && run.sig === sig && ca.pos - run.e <= 2) { run.e = ca.pos + 1; continue; }
        flushRun(); run = { P: ca.P, s: ca.pos, e: ca.pos + 1, sig, xline: xlineOf(cb.el) };
      }
    });
    flushRun();
  }
  const lineOfTok = (t, last) => { const cs = t.chars; const c = last ? cs[cs.length - 1] : cs[0]; return c && c.line; };
  // one hunk → findings
  function procHunk(h, o = {}) {
    let { D, I, prevA, nextA, prevB, nextB } = h;
    if (o.consumed) D = D.filter(t => !o.consumed.has(t));
    if (!D.length && !I.length) return;
    const j = T => T.map(t => t.f).join('');
    // the same characters, only spaced differently: a PDF does not store spaces reliably
    if (j(D) === j(I)) return;
    // [7–9] in the PDF is [7,8,9] in MDPI XML; “Sections 3.2 and 3.4” is “Section 3.2 and Section 3.4”
    if (D.length === 1 && /^[–\-—]$/.test(D[0].k) && prevA && nextA && /^\d+$/.test(prevA.k) && /^\d+$/.test(nextA.k) && I.length && I.filter(t => t.k !== ',').every(inXref)) {
      const a = Number(prevA.k), b = Number(nextA.k); const want = []; for (let n = a + 1; n < b; n++) want.push(',', String(n)); want.push(',');
      if (b > a + 1 && want.join(' ') === I.map(t => t.k).join(' ')) return;
    }
    if (I.length && I.every(t => LBL.test(t.k) && inXref(t)) && (!D.length || (D.length === 1 && I.length === 1 && (D[0].k === I[0].k + 's' || (D[0].k === 'Eqs' && I[0].k === 'Equation') || (D[0].k === 'Appendices' && I[0].k === 'Appendix'))))) return;
    if (D.length === 1 && /^[–\-—]$/.test(D[0].k) && prevA && nextA && I.length && I.some(inXref) && o.A && xLabelRange(o.A, o.A.indexOf(prevA), o.A.indexOf(nextA), I, LBL)) return;
    // what the comparer adds itself (“, ” between authors, “. ” after a label) and list labels
    I = I.filter(t => !(t.chars.length && t.chars.every(c => c.syn || (c.ctx && c.ctx.xlab))));
    // headings the PDF prints and the XML keeps as tags (“Abstract”, “Keywords:”), and the colon after a back-matter title
    D = D.filter(t => !HEADS.has(t.f.toLowerCase()) && !(t.blk && X_LSYM.test(t.k)) && !PDF_QED.test(t.k));
    // the end-of-proof box: a character in the XML, a drawn square in the PDF
    I = I.filter(t => !PDF_QED.test(t.k));
    if (o.noise) { D = D.filter(t => !o.noise.has(t.f.toLowerCase())); I = I.filter(t => !o.noise.has(t.f.toLowerCase())); }
    if (D.length && D.every(t => t.cls === 'P') && !I.length) { const pb = prevB && prevB.chars[0] && prevB.chars[0].ctx; if (pb && (pb.title || pb.lab)) return; if (D.every(t => /^[.:]$/.test(t.k))) return; }
    if (!D.length && !I.length) return;
    if (j(D) === j(I)) return;
    // authors: names only
    const loose = T => T.length && T.every(t => { const c = t.chars[0]; return c && c.ctx && c.ctx.loose; });
    if (loose(I) || (prevB && prevB.chars[0] && prevB.chars[0].ctx && prevB.chars[0].ctx.loose && nextB && nextB.chars[0] && nextB.chars[0].ctx && nextB.chars[0].ctx.loose)) {
      const words = T => T.filter(t => t.cls === 'L' && !/^(and|&)$/i.test(t.k)).map(t => t.f).join(' ');
      if (words(D) === words(I)) return;
    }
    // equations are not compared: TeX draws them glyph by glyph (sub- and superscripts out of order, accents, ≠ and big
    // brackets as separate glyphs, math letters in the text's italic font with mathpazo), so what the PDF text says about
    // an equation is not what it shows. Only real words next to an equation are compared (drones-4610788).
    // …a hunk next to an equation counts too: a lone italic letter the PDF set apart from the rest of its equation (R⊤t)
    const nearMath = [prevA, nextA, prevB, nextB].some(t => t && isMath(t));
    if (D.some(isMath) || I.some(isMath) || nearMath) {
      const mathish = t => isMath(t) || t.cls !== 'L' || [...t.k].length <= 3 || PDF_MATHWORD.test(t.k) || t.chars.every(c => c.i) || /\p{Ll}\p{Lu}/u.test(t.k);
      D = D.filter(t => !mathish(t)); I = I.filter(t => !mathish(t));
      if (!D.length && !I.length) return;
      if (j(D) === j(I)) return;
    }
    const xl = I.length ? xlineOf(tokXel(I[0])) : prevB ? xlineOf(tokXel(prevB)) : nextB ? xlineOf(tokXel(nextB)) : o.xel ? xlineOf(o.xel) : null;
    // text only in the PDF: reported where it sits in a line the XML also has (a word or phrase missing in the XML),
    // or when it is a whole paragraph in the article's text font; text drawn inside figures is neither
    // decided paragraph by paragraph, since text drawn in a figure often sits right before a paragraph the XML lacks
    const lA = prevA && lineOfTok(prevA, true), lN = nextA && lineOfTok(nextA, false);
    const inline = T => T.some(t => { const l = lineOfTok(t, false); return l && (l === lA || l === lN); });
    const bodyLike = T => { const lines = new Set(T.flatMap(t => t.chars).map(c => c.line)); return T.filter(t => t.cls === 'L').length >= 8 && lines.size >= 2 && [...lines].every(l => Math.abs(l.size - mainSize) < 1.2 && l.items.some(it => it.font.replace(/[-,].*$/, '') === bodyFont)); };
    if (D.length && !o.allD) { const byP = new Map(); D.forEach(t => { const Q = tokP(t); if (!byP.has(Q)) byP.set(Q, []); byP.get(Q).push(t); }); const ok = new Set(); byP.forEach(T => { if (inline(T) || bodyLike(T)) T.forEach(t => ok.add(t)); }); D = D.filter(t => ok.has(t)); }
    if (!D.length && !I.length) return;
    const okD = D.length > 0;
    const P = D.length ? tokP(D[0]) : prevA ? tokP(prevA) : nextA ? tokP(nextA) : o.anchorP;
    if (!P) return;
    if (okD && I.length && D.length <= 14 && I.length <= 14 && D.every(t => tokP(t) === P)) {
      let [s, e] = dRange(D); let pre = '', post = '';
      // a number shows whole: “0.9874” → “0.9847”, not “9874” → “9847”
      const num = D.concat(I).every(t => t.cls === 'N' || t.cls === 'P');
      if (num) { let s2 = s, e2 = e; while (s2 > 0 && /[\d.,]/.test(P.text[s2 - 1])) s2--; while (e2 < P.text.length && /\d/.test(P.text[e2] === '.' || P.text[e2] === ',' ? P.text[e2 + 1] || '' : P.text[e2])) e2 += /[.,]/.test(P.text[e2]) ? 2 : 1; pre = P.text.slice(s2, s); post = P.text.slice(e, e2); s = s2; e = e2; }
      push({ kind: 'xchg', P, s, e, text: P.text, from: clip(P.text.slice(s, e)), to: clip(pre + tokText(I) + post), num, xline: xl, page: P.page, where: o.where });
      return;
    }
    if (okD) {
      const groups = []; D.forEach(t => { const Q = tokP(t); const g = groups[groups.length - 1]; if (g && g.P === Q) g.T.push(t); else groups.push({ P: Q, T: [t] }); });
      groups.forEach(g => { const [s, e] = dRange(g.T); const whole = g.T.length >= 6 && g.P.text.slice(s, e).length >= g.P.text.trim().length * 0.9;
        push({ kind: whole ? 'xpara' : 'xmiss', P: g.P, s, e, text: g.P.text, from: clip(g.P.text.slice(s, e)), xline: xl, page: g.P.page, where: o.where }); });
    }
    if (I.length) {
      const at = prevA || nextA; const Q = at ? tokP(at) : o.anchorP; if (!Q) return;
      const [s, e] = at ? dRange([at]) : [0, Math.max(1, Q.text.length)];
      const xp = I.length >= 6 && I[0].blk && (!nextB || nextB.blk);
      push({ kind: xp ? 'xparax' : 'xadd', P: Q, s, e, text: Q.text, from: Q.text.slice(s, e), to: clip(tokText(I)), after: !!prevA, xline: xlineOf(tokXel(I[0])), page: Q.page, where: o.where });
    }
  }

  /* 3a. find the figures and tables in the PDF: a caption starts with its label (“Table 2.”) at the start of a paragraph */
  const A0 = tokenize(AS);
  const capAt = (A, k) => {
    const t = A[k]; if (!t || !/^(Figure|Table|Scheme|Chart|Box|Algorithm|Graph|Map|Diagram|Image|Photo|Plate)$/i.test(t.k)) return null;
    const c0 = t.chars[0]; const P = c0.P; const prevT = A[k - 1]; if (c0.pos > 1 && !(c0.b && prevT && lineOfTok(prevT, true) !== c0.line)) return null;
    let q = k + 1, n = '';
    if (!A[q] || A[q].blk) return null;
    if (A[q].cls === 'N' || /^[A-Z]$/.test(A[q].k)) {
      n = A[q].k; q++;
      if (/^[A-Z]$/.test(n) && A[q] && !A[q].sp && A[q].cls === 'N') { n += A[q].k; q++; }
      while (q + 1 < A.length && !A[q].sp && A[q].k === '.' && !A[q + 1].sp && A[q + 1].cls === 'N') { n += '.' + A[q + 1].k; q += 2; }
    }
    if (!n || !A[q] || !/^[.:|]$/.test(A[q].k)) return null;
    return { name: t.k[0].toUpperCase() + t.k.slice(1).toLowerCase() + ' ' + n, k, P };
  };
  // first pass: where the running text matches, to know where each float ends in the PDF
  const B0 = tokenize(XM);
  const pass1 = diff(A0, B0);
  const matched = new Uint8Array(A0.length); pass1.ops.forEach(op => { if (op[0] === '=') matched[op[1]] = 1; });
  const solidFrom = k => { let r = 0; for (let q = k; q < A0.length; q++) { if (matched[q]) { r++; if (r >= 6) return q - 5; } else r = 0; } return A0.length; };
  const caps = []; for (let k = 0; k < A0.length; k++) { const c = capAt(A0, k); if (c) caps.push(c); }
  const consumed = new Set();
  const usedF = new Set();
  // where the running text starts again after a table: a paragraph of two or more lines in the text size
  const colW = Math.max(...lay.lines.map(l => l.x1 - l.x0));
  const bodyAt = (q, stop) => {
    for (; q < stop; q++) {
      const t = A0[q]; if (!t.blk) continue; const P = tokP(t);
      if (!P || P.lines.length < 2 || Math.abs(P.size - mainSize) > 0.6 || P.lines[0].x1 - P.lines[0].x0 < colW * 0.6) continue;
      let n = 0, m = 0; for (let r = q; r < A0.length && (r === q || !A0[r].blk); r++) { n++; if (matched[r]) m++; }
      if (n >= 6 && m >= n * 0.6) return q;
    }
    return stop;
  };
  const segOf = (c, ci) => {
    const next = caps[ci + 1] ? caps[ci + 1].k : A0.length;
    let q = c.k; while (q < next && tokP(A0[q]) === c.P) q++;
    // a figure: its caption paragraph; a table: caption, table and footer, up to where the running text goes on
    return /^Table$/i.test(c.name.split(' ')[0]) ? Math.min(next, Math.max(q, Math.min(solidFrom(q), bodyAt(q, next)))) : q;
  };
  // the same label twice: text hidden inside a figure (an old caption under the image) — keep the caption closest to the XML
  const capCost = (c, ci, f) => { const capA = A0.slice(c.k, segOf(c, ci)).filter(t => tokP(t) === c.P); const capB = tokenize(f.S.slice(0, f.capEnd)); const d = diff(capA, capB); return d.ops.filter(op => op[0] !== '=').length; };
  const pick = new Map();
  caps.forEach((c, ci) => { const f = xFloats.find(x => x.name.toLowerCase() === c.name.toLowerCase()); if (!f) return; const cost = capCost(c, ci, f); const b = pick.get(f); if (!b || cost < b.cost) pick.set(f, { ci, cost }); });
  caps.forEach((c, ci) => {
    const f = xFloats.find(x => x.name.toLowerCase() === c.name.toLowerCase());
    // “Algorithm 1:”, “Box 1.” with no such float in the XML: the XML keeps it in the text (an <array>, <boxed-text>), compared there
    if (!f && !/^(Figure|Table|Scheme)$/i.test(c.name.split(' ')[0])) return;
    const end = segOf(c, ci);
    const seg = A0.slice(c.k, end); seg.forEach(t => consumed.add(t));
    if (f && pick.get(f).ci !== ci) return;
    if (!f) { const [s, e] = dRange([A0[c.k]]); push({ kind: 'xfloat', P: c.P, s, e: Math.max(e, s + c.name.length), text: c.P.text, from: c.name, miss: true, page: c.P.page }); return; }
    usedF.add(f); stat.floatsFound++;
    f.found = true;
    const Bf = tokenize(f.S);
    const capB = Bf.filter(t => t.chars.some(ch => ch.ctx && ch.ctx.zone === 'cap') || t.chars.every(ch => ch.syn || (ch.ctx && ch.ctx.lab)));
    const cellB = Bf.filter(t => !capB.includes(t));
    const capA = seg.filter(t => tokP(t) === c.P), restA = seg.filter(t => tokP(t) !== c.P);
    const dc = diff(capA, capB); dc.hunks.forEach(h => procHunk(h, { where: 'caption', allD: true, anchorP: c.P, xel: f.el, A: capA })); fmtPass(capA, capB, dc.ops, { where: 'caption' });
    if (f.table && (cellB.length || restA.length)) {
      // table cells: words missing on either side, whatever their order (cell order differs with merged cells)
      const cnt = new Map(); restA.forEach(t => { cnt.set(t.f, (cnt.get(t.f) || 0) + 1); });
      const xOnly = []; cellB.forEach(t => { const n = cnt.get(t.f) || 0; if (n) cnt.set(t.f, n - 1); else xOnly.push(t); });
      const cntB = new Map(); cellB.forEach(t => cntB.set(t.f, (cntB.get(t.f) || 0) + 1));
      const pOnly = []; restA.forEach(t => { const n = cntB.get(t.f) || 0; if (n) cntB.set(t.f, n - 1); else pOnly.push(t); });
      const sig = T => T.filter(t => t.cls !== 'P' && !isMath(t));
      const xo = sig(xOnly), po = sig(pOnly);
      if (xo.length || po.length) {
        // order-aware view for the message: diff the cells and keep only hunks with words from those sets
        const dt = diff(restA, cellB); const xs = new Set(xo), ps = new Set(po);
        dt.hunks.forEach(h => { const h2 = { ...h, D: h.D.filter(t => ps.has(t)), I: h.I.filter(t => xs.has(t)) }; if (h2.D.length || h2.I.length) procHunk(h2, { where: 'cell', allD: true, anchorP: c.P, xel: f.el, A: restA }); });
        fmtPass(restA, cellB, dt.ops, { where: 'cell' });
      } else { const dt = diff(restA, cellB); fmtPass(restA, cellB, dt.ops, { where: 'cell' }); }
    }
  });
  xFloats.forEach(f => { if (f.found) return; const P = PB[0]; if (P) push({ kind: 'xfloat', P, s: 0, e: 1, text: P.text, from: f.name, check: true, xline: xlineOf(f.el), page: null, notInPdf: true }); });

  /* 3b. the running text, without the figures and tables found above */
  const A1 = A0.filter(t => !consumed.has(t));
  const main = diff(A1, B0);
  stat.tok = A1.length; main.ops.forEach(op => { if (op[0] === '=') stat.same++; });
  // list labels: what the PDF prints before each item (“(1)”) ↔ the <label> or what list-type prints (“1.”) (Both, 2026-12-11)
  const labA = new Set();
  { const aOf = new Map(); main.ops.forEach(op => { if (op[0] === '=') aOf.set(B0[op[2]], op[1]); });
    const firstTok = new Map();
    B0.forEach(t => { if (!t.chars.length || t.chars.every(c => c.syn || (c.ctx && c.ctx.xlab))) return; const el = tokXel(t); const li = el && el.closest ? el.closest('list-item') : null; if (li && !firstTok.has(li)) firstTok.set(li, t); });
    const perList = new Map();
    firstTok.forEach((t, li) => {
      const ia = aOf.get(t); if (ia == null) return; const a = A1[ia]; const c0 = a.chars[0]; if (!c0 || !c0.line) return;
      const lt = String(c0.line.text || '').trim(); const k = lt.indexOf(a.t); if (k <= 0) return;
      const pl = lt.slice(0, k).replace(/\s+/g, ''); if (!pl || pl.length > 6) return;
      const xl = xListLabel(li); if (xl == null) return;
      if (!X_NUMLAB.test(pl) && !(xl && X_NUMLAB.test(xl))) return; // bullet symbols on both sides: not compared
      const lab = []; for (let j = ia - 1; j >= 0 && A1[j].chars[0] && A1[j].chars[0].line === c0.line && tokP(A1[j]) === tokP(a); j--) lab.unshift(A1[j]);
      lab.forEach(x => labA.add(x));
      if (pl === xl.replace(/\s+/g, '')) return;
      const l = li.parentNode; if (!perList.has(l)) perList.set(l, []); perList.get(l).push({ li, pl, xl, a, lab });
    });
    perList.forEach((bad, l) => { const f = bad[0]; const P = tokP(f.a); const [s, e] = f.lab.length ? dRange(f.lab) : dRange([f.a]); const hasLab = !!xFirst(f.li, 'label'); const lt = l.getAttribute('list-type') || '';
      const sh = f.xl ? `“${f.xl}”` : 'nothing'; const more = bad.length > 1 ? ` (${bad.length} items)` : '';
      const fix = hasLab ? `<label>${f.xl}</label> → <label>${f.pl}</label>` : `add <label>${f.pl}</label> to each item (list-type="${lt}" shows ${sh})`;
      push({ kind: 'xstruct', sub: 'listlab', P, s, e, text: P.text, from: `List label: ${sh} → “${f.pl}”${more}; ${fix}`, xline: xlineOf(xFirst(f.li, 'label') || f.li), page: P.page, where: 'body' }); });
  }
  main.hunks.forEach(h => procHunk(h, { where: 'body', A: A1, anchorP: PB[0], consumed: labA }));
  fmtPass(A1, B0, main.ops, { where: 'body' });

  /* 3c. references, one by one by their number */
  if (RS.length && xRefs.length) {
    const RA = tokenize(RS);
    // entries: a number and “.” at the start of a paragraph or line, counting up
    const starts = []; let want = 1;
    RA.forEach((t, k) => { if (t.cls === 'N' && Number(t.k) === want && RA[k + 1] && RA[k + 1].k === '.' && (t.blk || (t.chars[0].line && t.chars[0].line.items[0] && t.chars[0].line.items[0].s.trim().startsWith(t.k)) || (k && lineOfTok(RA[k - 1], true) !== lineOfTok(t, false)))) { starts.push({ k, n: want }); want++; } });
    const xByNum = new Map(); xRefs.forEach((r, j) => { const l = xFirst(r, 'label'); const m = l && l.textContent.match(/\d+/); xByNum.set(m ? Number(m[0]) : j + 1, r); });
    starts.forEach((s, j) => {
      const seg = RA.slice(s.k + 2, j + 1 < starts.length ? starts[j + 1].k : RA.length);
      const P = tokP(RA[s.k]);
      const r = xByNum.get(s.n);
      if (!r) { const [a, b] = dRange([RA[s.k]]); push({ kind: 'xrefmiss', P, s: a, e: b, text: P.text, from: String(s.n), page: P.page }); return; }
      stat.refsFound++; r._found = true;
      const Xr = []; const elem = xRefStream(r, Xr);
      // the PDF prints the DOI (“https://doi.org/10.…”), which xRefStream leaves out
      // …only when the PDF shows one: a DOI the XML adds is not reported (Both, 2026-11-28)
      const pdfDoi = /\bdoi\b/i.test(seg.map(t => t.k).join(' '));
      if (pdfDoi) xDesc(r, 'pub-id').filter(p => /^doi$/i.test(p.getAttribute('pub-id-type') || '')).forEach(p => { Xr.push({ ch: ' ', ctx: { ref: true }, el: p }); xStream(p, Xr, xSt0({ ref: true })); });
      let A = seg, B = tokenize(Xr);
      if (elem) { A = A.filter(t => t.cls !== 'P'); B = B.filter(t => t.cls !== 'P'); }
      // words in another order: element-citation parts are printed in the journal's order
      const cnt = new Map(); A.forEach(t => cnt.set(t.f, (cnt.get(t.f) || 0) + 1));
      const d = diff(A, B);
      const cA = new Map(cnt), cB = new Map(); B.forEach(t => cB.set(t.f, (cB.get(t.f) || 0) + 1));
      d.hunks.forEach(h => {
        const h2 = { ...h, D: h.D.filter(t => (cB.get(t.f) || 0) < (cA.get(t.f) || 0) || !cB.has(t.f)), I: h.I.filter(t => !cA.has(t.f) || (cB.get(t.f) || 0) > (cA.get(t.f) || 0)) };
        procHunk(h2, { where: 'ref', allD: true, noise: elem ? REF_NOISE : new Set(['crossref', 'pubmed', 'google', 'scholar', 'green', 'version', 'pmc']), anchorP: P, xel: r, A });
      });
    });
    xRefs.forEach(r => { if (r._found) return; const P = PB[refHead] || PB[PB.length - 1]; if (P) push({ kind: 'xrefadd', P, s: 0, e: Math.max(1, Math.min(P.text.length, 10)), text: P.text, from: ((xFirst(r, 'label') || {}).textContent || '').replace(/\.$/, ''), to: clip(r.textContent), xline: xlineOf(r), page: P.page }); });
  }

  /* 3c'. the Funding paragraph: “Funding:” in the PDF, the funding text in the XML */
  if (FS.length && XF.length) {
    let FA = tokenize(FS); const fP = tokP(FA[0]);
    let q = 0; while (q < FA.length && (FA[q].blk || /^(funding|:)$/i.test(FA[q].k))) q++;
    FA = FA.slice(q);
    const FB = tokenize(XF);
    const d = diff(FA, FB);
    d.hunks.forEach(h => procHunk(h, { where: 'funding', allD: true, anchorP: fP, xel: XF.find(c => c.el) && XF.find(c => c.el).el, A: FA }));
    fmtPass(FA, FB, d.ops, { where: 'funding' });
  } else if (FS.length) { const FA = tokenize(FS); const fP = tokP(FA[0]); if (fP) push({ kind: 'xpara', P: fP, s: 0, e: fP.text.length, text: fP.text, from: clip(fP.text), xline: meta ? xlineOf(meta) : null, page: fP.page, where: 'funding' }); }

  /* 3d. the first page's side column: academic editor, dates, copyright year */
  const sideText = lay.side.map(l => l.text).join('\n');
  const P1 = PB[0];
  const MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const dateIn = re => { const m = sideText.match(re); if (!m) return null; const mo = MON.indexOf(m[2].toLowerCase()); return mo < 0 ? null : { d: Number(m[1]), m: mo + 1, y: Number(m[3]), txt: m[0].replace(/\s+/g, ' ').trim() }; };
  const xDate = el => el ? { d: Number((xFirst(el, 'day') || {}).textContent || 0), m: Number((xFirst(el, 'month') || {}).textContent || 0), y: Number((xFirst(el, 'year') || {}).textContent || 0), el } : null;
  const fmtD = o => o.d ? `${o.d} ${MON[o.m - 1] ? MON[o.m - 1][0].toUpperCase() + MON[o.m - 1].slice(1) : o.m} ${o.y}` : `${o.y}`;
  if (meta && P1) {
    const hist = xFirst(meta, 'history');
    const xd = t => hist ? xEls(hist, 'date').find(d => (d.getAttribute('date-type') || '') === t) : null;
    const pubEl = xEls(meta, 'pub-date').find(d => /^(epub|pub)$/.test(d.getAttribute('pub-type') || d.getAttribute('date-type') || '')) || null;
    [['Received', 'received', xd('received')], ['Revised', 'rev-recd', xd('rev-recd')], ['Accepted', 'accepted', xd('accepted')], ['Published', 'published', pubEl]].forEach(([lab, dt, el]) => {
      const p = dateIn(new RegExp(lab + ':?\\s*(\\d{1,2})\\s+([A-Za-z]+)\\s+(\\d{4})', 'i'));
      if (!p) return; const x = xDate(el);
      if (!x) { push({ kind: 'xmeta', P: P1, s: 0, e: 1, text: P1.text, sub: 'datemiss', from: p.txt, to: dt, xline: xlineOf(hist || meta), page: 1, side: true }); return; }
      if (x.d !== p.d || x.m !== p.m || x.y !== p.y) push({ kind: 'xmeta', P: P1, s: 0, e: 1, text: P1.text, sub: 'date', from: fmtD(p), to: fmtD(x), lab, dt, xline: xlineOf(el), page: 1, side: true });
    });
    const em = sideText.replace(/\n/g, ' ').match(/Academic Editors?:\s*(.+?)(?=\s+(?:Received|Revised|Accepted|Published|Citation|Copyright)\b|$)/i);
    if (em) {
      const pNames = em[1].split(/\s*(?:,|\band\b)\s*/).map(s => s.trim()).filter(Boolean);
      const xEd = xDesc(meta, 'contrib').filter(c => c.getAttribute('contrib-type') === 'editor').map(c => { const nm = xFirst(c, 'name'); const g = nm && xFirst(nm, 'given-names'), s = nm && xFirst(nm, 'surname'); return { t: [g && g.textContent.trim(), s && s.textContent.trim()].filter(Boolean).join(' ') || c.textContent.trim(), el: c }; });
      const nz = s => s.normalize('NFC').replace(/\s+/g, ' ').toLowerCase();
      pNames.forEach(n => { if (!xEd.some(e => nz(e.t) === nz(n))) push({ kind: 'xmeta', P: P1, s: 0, e: 1, text: P1.text, sub: 'editor', from: n, to: xEd.map(e => e.t).join(', '), xline: xEd[0] ? xlineOf(xEd[0].el) : xlineOf(meta), page: 1, side: true }); });
    }
    const cy = sideText.match(/©\s*(\d{4})/); const xcy = xFirst(xFirst(meta, 'permissions'), 'copyright-year');
    if (cy && xcy && xcy.textContent.trim() !== cy[1]) push({ kind: 'xmeta', P: P1, s: 0, e: 1, text: P1.text, sub: 'cyear', from: cy[1], to: xcy.textContent.trim(), xline: xlineOf(xcy), page: 1, side: true });
  }
  /* 3e. equations, from the .tex the PDF was made from (opts.tex): each one against the XML's MathML */
  let texStats = null;
  if (opts.tex) {
    const tr = texCompare(typeof opts.tex === 'string' ? opts.tex : new TextDecoder().decode(opts.tex), X, xlineOf);
    texStats = tr.stat;
    tr.items.forEach((it, k) => { const P = { idx: 1e6 + k, text: it.texSrc, page: null }; items.push({ ...it, P, s: 0, e: 0, text: it.texSrc, page: null }); });
  }
  // the XML was not well-formed and was read after fixing these
  if (P1) repairs.forEach(r => push({ kind: 'xstruct', P: P1, s: 0, e: 1, text: P1.text, sub: 'syntax', from: xRepairMsg(r), xline: r.line, page: null }));

  /* --- 4. messages (style: “XML line N: …”, “wrong” → “right”, Both 2026-11-28) --- */
  const WHERE = w => ({ caption: 'Caption: ', cell: 'Table: ', ref: 'Reference: ', funding: 'Funding: ' })[w] || '';
  const uC = ch => `${ch} (&#x${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')};)`;
  const symHint = (from, to) => {
    const sp = v => [...new Set([...String(v || '')].filter(ch => !/[A-Za-z0-9\s.,;:()\[\]]/.test(ch)))];
    const a = sp(from), b = sp(to); const pS = a.filter(c => !b.includes(c)), xS = b.filter(c => !a.includes(c));
    if ((!pS.length && !xS.length) || pS.length + xS.length > 4) return '';
    if (pS.length && xS.length) return `\n→ use ${pS.map(uC).join(', ')} instead of ${xS.map(uC).join(', ')}`;
    return '';
  };
  const VN = { i: '<italic>', b: '<bold>' };
  const eqName = it => it.lbl ? `Eq. ${it.lbl}` : it.inline ? 'Inline equation' : 'Equation';
  const msg = it => {
    const W0 = WHERE(it.where);
    switch (it.kind) {
      case 'xmiss': return W0 + `add “${it.from}”`;
      case 'xpara': return W0 + 'add this paragraph (missing)';
      case 'xadd': return W0 + `delete “${it.to}” ${it.after ? 'after' : 'before'} this`;
      case 'xparax': return W0 + `delete paragraph “${it.to}” (not in the PDF)`;
      case 'xchg': return W0 + `“${it.to}” → “${it.from}”` + (String(it.from).length <= 12 && String(it.to).length <= 12 ? symHint(it.from, it.to) : '');
      case 'xfmt': return W0 + `“${it.from}”: ` + it.sig.split(',').map(d => {
        if (d[1] === '+' || d[1] === '-') return (d[1] === '+' ? 'add ' : 'remove ') + VN[d[0]];
        const [a, b] = d.slice(2).split('>'); return a === 'base' ? `remove <${b}>` : b === 'base' ? `add <${a}>` : `<${b}> → <${a}>`;
      }).join('; ');
      case 'xfloat': return it.notInPdf ? `${it.from}: not found in the PDF; check the label or delete it` : `add ${it.from} (missing)`;
      case 'xrefmiss': return `add reference ${it.from}`;
      case 'xrefadd': return `delete extra reference no. ${it.from}: “${it.to}”`;
      case 'xmeta':
        if (it.sub === 'date') return `${it.lab} date ${it.to} → ${it.from}`;
        if (it.sub === 'datemiss') return `add <date date-type="${it.to}">: ${it.from}`;
        if (it.sub === 'editor') return `Academic editor: add “${it.from}”${it.to ? ` (XML has “${it.to}”)` : ''}`;
        if (it.sub === 'cyear') return `<copyright-year> ${it.to} → ${it.from}`;
        return it.sub;
      case 'xstruct': return it.from;
      // equations against the .tex (the same wording as XML ↔ Word, with “TeX” for “Word”)
      case 'xmath': return `${eqName(it)}: “${it.ctxA || ''}${it.to}${it.ctxB || ''}” → “${it.ctxA || ''}${it.from}${it.ctxB || ''}”\nTeX: ${clip(it.full)}\nXML: ${clip(it.fullX)}` + symHint(it.from, it.to);
      case 'xmathfmt': {
        const qs = a => [...new Set(a)].map(x => `“${x}”`).join(', ');
        const fix = [];
        if (it.itW && it.itW.length) fix.push(it.boldIt ? `make italic ${qs(it.itW)} (mathvariant="bold-italic")` : `make italic ${qs(it.itW)} (<mi> without mathvariant)`);
        if (it.itX && it.itX.length) fix.push(`make upright ${qs(it.itX)} (mathvariant="normal")`);
        if (it.bW && it.bW.length) fix.push(`make bold ${qs(it.bW)} (mathvariant="bold" or "bold-italic")`);
        if (it.bX && it.bX.length) fix.push(`remove bold ${qs(it.bX)} (delete mathvariant="bold…")`);
        (it.vD || []).forEach(d => { const ss = qs(d.s); if (d.w !== 'normal') fix.push(`${ss} → mathvariant="${d.w}"`); else if (d.wi === 'u') fix.push(`${ss} → mathvariant="normal"`); else fix.push(`${ss}: delete mathvariant="${d.x}…"`); });
        return `${eqName(it)}: ` + fix.join('; ');
      }
      case 'xmathrows': return `${eqName(it)}: ${it.to} → ${it.from} rows (<mtr>), as in the TeX\nTeX: ${clip(it.texSrc)}`;
      case 'xmathmiss': return `add the equation at TeX line ${it.texLine} (not found in the XML): ${clip(it.texSrc)}`;
    }
    return it.kind;
  };
  const XCHECK = new Set(['xmeta']);
  const findings = items.map(it => {
    const m = msg(it); const eq = /^(Equation\b|Eq\. |Inline equation\b)/.test(m);
    return { it, sev: XCHECK.has(it.kind) || it.check ? 'check' : 'error', msg: (it.xline ? `XML line ${it.xline}${eq ? ', ' : ': '}` : 'XML: ') + m };
  });
  findings.sort((a, b) => (a.it.side ? -1 : 0) - (b.it.side ? -1 : 0) || a.it.P.idx - b.it.P.idx || a.it.s - b.it.s);
  // the same finding twice (a word in a caption and in the running text) is listed once
  const seen = new Set(); const uniq = findings.filter(f => { const k = f.msg + '|' + f.it.P.idx + '|' + f.it.s; if (seen.has(k)) return false; seen.add(k); return true; });
  const out = uniq.map(f => { const it = f.it; return { kind: it.kind, sev: f.sev, para: null, label: it.page ? `PDF p. ${it.page}` : it.texLine ? `TeX line ${it.texLine}` : '', page: it.page || null, text: it.side ? lay.side.map(l => l.text).join(' ') : it.P.text, s: it.side ? 0 : it.s, e: it.side ? 0 : it.e, from: it.from, to: it.to, xline: it.xline || null, where: it.where || null, ...(it.texLine ? { texLine: it.texLine } : {}), msg: f.msg }; });
  const pdfStats = { pages: stat.pages, tok: stat.tok, same: stat.same, floats: stat.floats, floatsFound: stat.floatsFound, refs: stat.refs, refsFound: stat.refsFound, pdfFloats: caps.length };
  const res = { mode: 'pdf', items: out, pdfStats, blob: null, stats: { totalTok: 0, missTok: 0 } };
  if (texStats) res.texStats = { texDisp: texStats.texDisp, texInline: texStats.texInline, xmlDisp: texStats.xmlDisp, xmlInline: texStats.xmlInline, paired: texStats.paired, skipped: texStats.skipped, unknown: texStats.unknown };
  return res;
}
// plain-text report of an XML ↔ PDF comparison
function comparePdfReport(res, names) {
  const L = [`XML ↔ PDF comparison`, `XML: ${names.xml}`, `PDF: ${names.pdf}`].concat(names.tex ? [`TeX (equations): ${names.tex}`] : []).concat([`${res.items.length} difference(s)`, '']);
  res.items.forEach((it, k) => { L.push(`${k + 1}. [${it.sev === 'check' ? 'Check' : 'Fix'}]${it.page ? ` PDF page ${it.page}` : it.texLine ? ` TeX line ${it.texLine}` : ''}`); L.push('   ' + it.msg.replace(/\n/g, '\n   ')); });
  return L.join('\n') + '\n';
}
