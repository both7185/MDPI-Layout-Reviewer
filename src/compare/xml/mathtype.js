/* ---- MathType equations (OLE objects, Equation.DSMT4) ----
   Word shows only a picture of a MathType equation, but the object keeps the equation itself:
   oleObjectN.bin is a Compound File whose “Equation Native” stream holds MTEF 5 (Design Science's
   format). It is read here into the same linear items as OMML and MathML, so a MathType equation
   is compared with the XML like a Word equation: symbols, structure, italic and bold.
   Anything this reader does not know (another MTEF version, long division, bra-ket …) leaves
   the equation unread, and it is compared by its label only, as before. */

// one stream of a Compound File (OLE2): sectors chained through the FAT, small streams in the mini stream
function xCfbStream(b, want) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u32 = o => dv.getUint32(o, true), u16 = o => dv.getUint16(o, true);
  if (b.length < 512 || u32(0) !== 0xE011CFD0 || u32(4) !== 0xE11AB1A1) return null;
  const ss = 1 << u16(0x1E), mss = 1 << u16(0x20);
  const sec = n => (n + 1) * ss;
  const END = 0xFFFFFFFA;
  const difat = []; for (let i = 0; i < 109; i++) difat.push(u32(0x4C + i * 4));
  for (let d = u32(0x44), n = u32(0x48); n-- > 0 && d < END && sec(d) + ss <= b.length;) { for (let i = 0; i < ss / 4 - 1; i++) difat.push(u32(sec(d) + i * 4)); d = u32(sec(d) + ss - 4); }
  const fat = [];
  for (let k = 0; k < u32(0x2C) && k < difat.length; k++) { const o = sec(difat[k]); if (o + ss > b.length) return null; for (let i = 0; i < ss / 4; i++) fat.push(u32(o + i * 4)); }
  const chain = (s, F) => { const o = []; while (s < END && o.length < 1e6) { if (s >= F.length) return null; o.push(s); s = F[s]; } return o; };
  const read = (s, size) => { const c = chain(s, fat); if (!c) return null; const out = new Uint8Array(size); let p = 0; for (const n of c) { const k = Math.min(ss, size - p); if (k <= 0) break; if (sec(n) + k > b.length) return null; out.set(b.subarray(sec(n), sec(n) + k), p); p += k; } return p === size ? out : null; };
  const dc = chain(u32(0x30), fat); if (!dc) return null;
  const dirs = [];
  for (const n of dc) for (let i = 0; i < ss / 128; i++) {
    const o = sec(n) + i * 128; if (o + 128 > b.length) return null;
    const nl = Math.min(64, u16(o + 64)); let name = ''; for (let j = 0; j + 2 < nl; j += 2) name += String.fromCharCode(u16(o + j));
    dirs.push({ name, type: b[o + 66], start: u32(o + 116), size: u32(o + 120) });
  }
  const ent = dirs.find(d => d.type === 2 && d.name === want); if (!ent || !dirs[0]) return null;
  if (ent.size >= u32(0x38)) return read(ent.start, ent.size);
  const mfc = chain(u32(0x3C), fat); if (!mfc) return null;
  const mf = []; for (const n of mfc) for (let i = 0; i < ss / 4; i++) mf.push(u32(sec(n) + i * 4));
  const ms = read(dirs[0].start, dirs[0].size); const c = ms && chain(ent.start, mf); if (!c) return null;
  const out = new Uint8Array(ent.size); let p = 0;
  for (const n of c) { const k = Math.min(mss, ent.size - p); if (k <= 0) break; if (n * mss + k > ms.length) return null; out.set(ms.subarray(n * mss, n * mss + k), p); p += k; }
  return out;
}

// MTEF 5 records → a tree of lines, characters, templates, piles and matrices
function xMtefParse(s) {
  if (!s || s.length < 34) return null;
  const m = s.subarray(s[0] | s[1] << 8); let p = 0;
  const u8 = () => { if (p >= m.length) throw new Error('MTEF: end of data'); return m[p++]; };
  const u16 = () => { const v = u8(); return v | u8() << 8; };
  const uint = () => { const v = u8(); return v === 255 ? u16() : v; };
  const str = () => { let t = ''; for (let c = u8(); c; c = u8()) t += String.fromCharCode(c); return t; };
  const nibbles = n => { let half = 0; for (let k = 0; k < n;) { const b = m[p]; if (b === undefined) throw new Error('MTEF: end of data'); const v = half ? b & 15 : b >> 4; if (half) p++; half ^= 1; if (v === 15) k++; } if (half) p++; };
  if (u8() !== 5) return null; // MTEF 5: MathType 4 and later
  u8(); u8(); u8(); u8(); str(); u8();
  const styles = [], fsd = [];
  const nudge = o => { if (o & 8) { const a = u8(), b = u8(); if (a === 128 && b === 128) { u16(); u16(); } } };
  const ruler = () => { const n = u8(); for (let k = 0; k < n; k++) { u8(); u16(); } };
  const list = d => { if (d > 60) throw new Error('MTEF: too deep'); const L = []; for (;;) { const r = rec(d); if (r === null) return L; if (r) L.push(r); } };
  function rec(d) {
    const t = u8();
    switch (t) {
      case 0: return null; // END
      case 1: { const o = u8(); nudge(o); if (o & 4) u16(); if (o & 2) ruler(); return { t: 'line', kids: o & 1 ? [] : list(d + 1), nul: !!(o & 1) }; }
      case 2: { // CHAR: typeface (+128), MTCode (Unicode), font position, embellishments
        const o = u8(); nudge(o); const tf = u8() - 128;
        const ch = o & 0x20 ? null : u16(); if (o & 4) u8(); if (o & 0x10) u16();
        return { t: 'char', tf, ch, emb: o & 1 ? list(d + 1) : [] };
      }
      case 3: { const o = u8(); nudge(o); const sel = u8(); let v = u8(); if (v & 0x80) v = (v & 0x7F) | (u8() << 7); u8(); return { t: 'tmpl', sel, v, kids: list(d + 1) }; }
      case 4: { const o = u8(); nudge(o); u8(); u8(); if (o & 2) ruler(); return { t: 'pile', kids: list(d + 1) }; }
      case 5: { const o = u8(); nudge(o); u8(); u8(); u8(); const rows = u8(), cols = u8(); p += Math.ceil((rows + 1) / 4) + Math.ceil((cols + 1) / 4); return { t: 'matrix', rows, cols, kids: list(d + 1) }; }
      case 6: { const o = u8(); nudge(o); return { t: 'emb', e: u8() }; }
      case 7: ruler(); return 0;
      case 8: { const fi = uint(); fsd.push({ fi, cs: u8() }); return 0; } // FONT_STYLE_DEF: typeface −n
      case 9: { const a = u8(); if (a === 101) u16(); else if (a === 100) { u8(); u16(); } else u8(); return 0; } // SIZE
      case 10: case 11: case 12: case 13: case 14: return 0; // FULL, SUB, SUB2, SYM, SUBSYM
      case 15: uint(); return 0; // COLOR
      case 16: { const o = u8(); p += o & 1 ? 8 : 6; if (o & 4) str(); return 0; } // COLOR_DEF
      case 17: uint(); str(); return 0; // FONT_DEF
      case 18: { u8(); nibbles(u8()); nibbles(u8()); const n = u8(); for (let k = 0; k < n; k++) { const fi = u8(); styles.push(fi ? u8() : 0); } return 0; } // EQN_PREFS: style k → bold 1, italic 2
      case 19: str(); return 0; // ENCODING_DEF
      default: if (t >= 100) { p += u16(); return 0; } throw new Error('MTEF: record ' + t);
    }
  }
  const top = list(0);
  return { top, styles, fsd };
}

// MTEF tree → linear items {c, it, b} and structure markers, as linOmml makes them
const X_MT_FENCE = { 0: '⟨⟩', 1: '()', 2: '{}', 3: '[]', 4: '||', 5: '‖‖', 6: '⌊⌋', 7: '⌈⌉', 8: '⟦⟧' };
const X_MT_EMB = { 2: '̇', 3: '̈', 4: '⃛', 8: '̃', 9: '̂', 10: '̸', 11: '⃗', 12: '⃖', 13: '⃡', 14: '⃑', 15: '⃐', 17: '̄', 19: '̑', 20: '̆', 24: '⃜', 25: '̣', 26: '̤', 29: '̲', 30: '̰', 32: '̮' };
const X_MT_PRIME = { 5: '′', 6: '″', 7: '‵', 18: '‴' };
const X_MT_LL = { 'ℬ': 'Bscript', 'ℰ': 'Escript', 'ℱ': 'Fscript', 'ℋ': 'Hscript', 'ℐ': 'Iscript', 'ℒ': 'Lscript', 'ℳ': 'Mscript', 'ℛ': 'Rscript', 'ℯ': 'escript', 'ℊ': 'gscript', 'ℴ': 'oscript', 'ℭ': 'Cfraktur', 'ℌ': 'Hfraktur', 'ℑ': 'Ifraktur', 'ℜ': 'Rfraktur', 'ℨ': 'Zfraktur', 'ℂ': 'Cdouble-struck', 'ℍ': 'Hdouble-struck', 'ℕ': 'Ndouble-struck', 'ℙ': 'Pdouble-struck', 'ℚ': 'Qdouble-struck', 'ℝ': 'Rdouble-struck', 'ℤ': 'Zdouble-struck', 'ℎ': 'hnormal-it' };
const X_MT_AL = ['normal-b', 'normal-it', 'normal-bit', 'script', 'script-b', 'fraktur', 'double-struck', 'fraktur-b', 'sans-serif', 'sans-serif-b', 'sans-serif-it', 'sans-serif-bit', 'monospace'];
function xMtAlpha(c) {
  let base, kind;
  if (X_MT_LL[c]) { base = X_MT_LL[c][0]; kind = X_MT_LL[c].slice(1); }
  else { const u = c.codePointAt(0); if (u < 0x1D400 || u > 0x1D6A3) return null; const k = Math.floor((u - 0x1D400) / 52), r = (u - 0x1D400) % 52; base = String.fromCharCode(r < 26 ? 65 + r : 97 + r - 26); kind = X_MT_AL[k]; }
  const [v, f] = kind.split('-').length > 1 && /^(b|it|bit)$/.test(kind.split('-').pop()) ? [kind.replace(/-(b|it|bit)$/, ''), kind.split('-').pop()] : [kind, ''];
  return { c: base, v: v, it: /it/.test(f), b: /b/.test(f) };
}
function linMtef(T) {
  const out = []; const mk = (o, c) => o.push({ c, mk: true });
  const style = tf => tf > 0 ? (T.styles[tf - 1] || 0) : tf < 0 ? ((T.fsd[-tf - 1] || {}).cs || 0) : 0;
  const isNull = n => !n || (n.t === 'line' && (n.nul || !n.kids.length));
  const lines = n => n.kids.filter(k => k.t !== 'char');
  const chars = n => n.kids.filter(k => k.t === 'char');
  const ch = n => n.ch == null ? null : String.fromCodePoint(n.ch);
  function obj(n, o) {
    switch (n.t) {
      case 'line': n.kids.forEach(k => obj(k, o)); return;
      case 'pile': mk(o, 'mat{'); n.kids.forEach((k, i) => { if (i) mk(o, ';'); obj(k, o); }); mk(o, '}'); return;
      case 'matrix': { mk(o, 'mat{'); n.kids.forEach((k, i) => { if (i && n.cols && i % n.cols === 0) mk(o, ';'); obj(k, o); }); mk(o, '}'); return; }
      case 'char': {
        if (n.tf === 23) return; // alignment mark
        if (n.tf === 24) { o.push({ c: ' ', it: null }); return; } // MathType space
        const c = ch(n); if (c == null) throw new Error('MTEF: character without MTCode');
        if (/[-]/.test(c)) throw new Error('MTEF: private character');
        const s = style(n.tf); const L = /\p{L}/u.test(c);
        // a fullwidth character from the East Asian text style (U+FF0C “，”, U+FF1A “：”) is read as its ASCII form
        const fw = n.tf === 12 && /[\uFF01-\uFF5E]/.test(c) ? String.fromCharCode(c.charCodeAt(0) - 0xFEE0) : null;
        // a script, fraktur or double-struck letter (ℱ, 𝒜, ℝ …) is the letter with that mathvariant, as MathML writes it
        const al = xMtAlpha(c);
        const item = al ? { c: al.c, it: al.it, b: al.b, v: al.v } : { c: fw || c, it: L ? !!(s & 2) : null, b: !!(s & 1), v: 'normal' };
        let pr = '';
        for (const e of n.emb) { if (X_MT_PRIME[e.e]) pr += X_MT_PRIME[e.e]; else if (X_MT_EMB[e.e]) item.c += X_MT_EMB[e.e]; else throw new Error('MTEF: embellishment ' + e.e); }
        xPushC(o, item); if (pr) o.push({ c: pr, it: null });
        return;
      }
      case 'tmpl': return tmpl(n, o);
      default: throw new Error('MTEF: ' + n.t);
    }
  }
  const sub = (n, o) => { const t = []; if (n) obj(n, t); t.forEach(x => o.push(x)); return t; };
  const grp = n => { const t = []; if (n) obj(n, t); return t; };
  function tmpl(n, o) {
    const S = lines(n), C = chars(n), sel = n.sel;
    if (sel <= 8) { // fences: slot, then the left and/or right fence characters
      const pair = X_MT_FENCE[sel]; const cs = C.map(ch).map(c => c && !/[-]/.test(c) ? c : null);
      const hasL = !!(n.v & 1), hasR = !!(n.v & 2);
      const l = hasL ? cs[0] || pair[0] : '', r = hasR ? cs[hasL ? 1 : 0] || pair[1] : '';
      const inner = grp(S[0]); const st = xTall(inner) ? true : undefined; const dp = {};
      const dl = c => st === undefined ? { c, it: null } : { c, it: null, st, sty: 'delim', dp, pair: (l || '') + '…' + (r || '') };
      if (l) o.push(dl(l)); inner.forEach(x => o.push(x)); if (r) o.push(dl(r)); return;
    }
    switch (sel) {
      case 10: { o.push({ c: '√', it: null }); const d = grp(S[1]); if (d.length) { mk(o, '['); d.forEach(x => o.push(x)); mk(o, ']'); } mk(o, '{'); sub(S[0], o); mk(o, '}'); return; }
      case 11: if (n.v & 2) { sub(S[0], o); o.push({ c: '/', it: null }); sub(S[1], o); return; } mk(o, 'frac{'); sub(S[0], o); mk(o, '}{'); sub(S[1], o); mk(o, '}'); return;
      case 12: xAccent(o, grp(S[0]), '̲'); return;
      case 13: xAccent(o, grp(S[0]), '¯'); return;
      case 15: case 16: case 17: case 18: case 19: case 20: case 21: case 22: { // integrals and big operators: main, lower, upper, operator
        const op = C.length ? ch(C[C.length - 1]) : null; if (!op || /[-]/.test(op)) throw new Error('MTEF: operator');
        const [main, lo, up] = sel >= 21 ? [null, S[0], S[1]] : S;
        o.push({ c: op, it: null });
        if (!isNull(lo)) { mk(o, '_{'); sub(lo, o); mk(o, '}'); }
        if (!isNull(up)) { mk(o, '^{'); sub(up, o); mk(o, '}'); }
        if (main) sub(main, o); return;
      }
      case 23: sub(S[0], o); if (!isNull(S[1])) { mk(o, '_{'); sub(S[1], o); mk(o, '}'); } if (!isNull(S[2])) { mk(o, '^{'); sub(S[2], o); mk(o, '}'); } return; // lim, max, argmin …
      case 27: case 28: case 29: // scripts after (or before) the base, which is what stands next to them in the line
        if (!isNull(S[0])) { mk(o, '_{'); sub(S[0], o); mk(o, '}'); }
        if (!isNull(S[1])) { mk(o, '^{'); sub(S[1], o); mk(o, '}'); }
        return;
      case 31: xAccent(o, grp(S[0]), n.v & 1 ? '⃖' : '⃗'); return;
      case 32: xAccent(o, grp(S[0]), '̃'); return;
      case 33: xAccent(o, grp(S[0]), '̂'); return;
      case 35: case 36: case 37: sub(S[0], o); return; // status, strike-through, box: the content
      default: throw new Error('MTEF: template ' + sel);
    }
  }
  T.top.forEach(n => obj(n, out));
  return out;
}

// every MathType object of the document, read before the comparison: w:object → linear items, or null when it cannot be read
const X_MTL = new WeakMap();
async function xMtLoad(O, doc) {
  const RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  for (const ob of doc.getElementsByTagNameNS(W, 'object')) {
    const ole = [...ob.getElementsByTagName('*')].find(e => e.localName === 'OLEObject' && /^Equation\.DSMT/i.test(e.getAttribute('ProgID') || ''));
    if (!ole) continue;
    let lin = null;
    try {
      const id = ole.getAttributeNS(RNS, 'id') || ole.getAttribute('r:id'); const rel = id && O.rels[id];
      if (rel && !rel.external) {
        const path = rel.target.startsWith('/') ? rel.target.slice(1) : (O.dir + rel.target).replace(/[^/]+\/\.\.\//g, '');
        const f = O.zip.file(path);
        const T = f && xMtefParse(xCfbStream(await f.async('uint8array'), 'Equation Native'));
        if (T) { lin = linMtef(T); if (!lin.some(x => !x.mk && x.c.trim())) lin = null; }
      }
    } catch (e) { lin = null; }
    X_MTL.set(ob, lin);
  }
}
