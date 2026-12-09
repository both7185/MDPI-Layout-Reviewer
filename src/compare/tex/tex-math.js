/* ---- LaTeX source (.tex): its equations, read into the same linear form as MathML (linMml) ---- */
// The PDF cannot tell what an equation says (TeX draws it glyph by glyph), so XML ↔ PDF leaves equations out.
// With the .tex the PDF was made from, each equation is read from its source and compared with the XML's MathML.
const TEX_SYM = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', varkappa: 'ϰ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', omicron: 'ο', pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ',
  chi: 'χ', psi: 'ψ', omega: 'ω', digamma: 'ϝ', imath: 'ı', jmath: 'ȷ', ell: 'ℓ', wp: '℘', hbar: 'ℏ', hslash: 'ℏ', aleph: 'ℵ', beth: 'ℶ', eth: 'ð',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  varGamma: 'Γ', varDelta: 'Δ', varTheta: 'Θ', varLambda: 'Λ', varXi: 'Ξ', varPi: 'Π', varSigma: 'Σ', varUpsilon: 'Υ', varPhi: 'Φ', varPsi: 'Ψ', varOmega: 'Ω',
  leq: '≤', le: '≤', geq: '≥', ge: '≥', leqslant: '⩽', geqslant: '⩾', neq: '≠', ne: '≠', approx: '≈', sim: '∼', simeq: '≃', cong: '≅', equiv: '≡', propto: '∝', ll: '≪', gg: '≫',
  lesssim: '≲', gtrsim: '≳', prec: '≺', succ: '≻', preceq: '⪯', succeq: '⪰', doteq: '≐', triangleq: '≜', coloneqq: '≔', eqqcolon: '≕', asymp: '≍', nleq: '≰', ngeq: '≱',
  times: '×', cdot: '⋅', div: '÷', pm: '±', mp: '∓', ast: '∗', star: '⋆', circ: '∘', bullet: '∙', oplus: '⊕', ominus: '⊖', otimes: '⊗', oslash: '⊘', odot: '⊙', dagger: '†', ddagger: '‡',
  cup: '∪', cap: '∩', setminus: '∖', smallsetminus: '∖', sqcup: '⊔', sqcap: '⊓', uplus: '⊎', wedge: '∧', land: '∧', vee: '∨', lor: '∨', neg: '¬', lnot: '¬', amalg: '⨿', wr: '≀',
  in: '∈', notin: '∉', ni: '∋', owns: '∋', subset: '⊂', supset: '⊃', subseteq: '⊆', supseteq: '⊇', subsetneq: '⊊', supsetneq: '⊋', sqsubseteq: '⊑', sqsupseteq: '⊒',
  emptyset: '∅', varnothing: '∅', infty: '∞', partial: '∂', nabla: '∇', forall: '∀', exists: '∃', nexists: '∄', top: '⊤', bot: '⊥', perp: '⊥', parallel: '∥', nparallel: '∦',
  mid: '∣', nmid: '∤', angle: '∠', measuredangle: '∡', triangle: '△', square: '□', Box: '□', blacksquare: '■', diamond: '⋄', Diamond: '◇', lozenge: '◊', checkmark: '✓',
  to: '→', rightarrow: '→', leftarrow: '←', gets: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', implies: '⟹', impliedby: '⟸', iff: '⟺',
  longrightarrow: '⟶', longleftarrow: '⟵', Longrightarrow: '⟹', Longleftarrow: '⟸', longleftrightarrow: '⟷', Longleftrightarrow: '⟺', mapsto: '↦', longmapsto: '⟼',
  uparrow: '↑', downarrow: '↓', Uparrow: '⇑', Downarrow: '⇓', updownarrow: '↕', nearrow: '↗', searrow: '↘', swarrow: '↙', nwarrow: '↖', hookrightarrow: '↪', hookleftarrow: '↩',
  rightleftharpoons: '⇌', leftrightharpoons: '⇋', rightharpoonup: '⇀', leftharpoonup: '↼',
  sum: '∑', prod: '∏', coprod: '∐', int: '∫', iint: '∬', iiint: '∭', oint: '∮', bigcup: '⋃', bigcap: '⋂', bigvee: '⋁', bigwedge: '⋀', bigoplus: '⨁', bigotimes: '⨂', bigodot: '⨀', biguplus: '⨄', bigsqcup: '⨆',
  ldots: '…', dots: '…', dotsc: '…', dotsb: '⋯', dotsm: '⋯', dotso: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱', prime: '′', degree: '°', therefore: '∴', because: '∵', models: '⊨', vdash: '⊢', dashv: '⊣',
  langle: '⟨', rangle: '⟩', lceil: '⌈', rceil: '⌉', lfloor: '⌊', rfloor: '⌋', lbrace: '{', rbrace: '}', lbrack: '[', rbrack: ']', vert: '|', lvert: '|', rvert: '|', Vert: '‖', lVert: '‖', rVert: '‖',
  backslash: '∖', colon: ':', Re: 'ℜ', Im: 'ℑ', sharp: '♯', flat: '♭', natural: '♮', clubsuit: '♣', heartsuit: '♡', spadesuit: '♠', diamondsuit: '♢', mho: '℧', complement: '∁',
  lhd: '⊲', rhd: '⊳', unlhd: '⊴', unrhd: '⊵', bowtie: '⋈', smile: '⌣', frown: '⌢', circledast: '⊛', boxplus: '⊞', boxtimes: '⊠', cdotp: '⋅', ldotp: '.',
  '%': '%', '&': '&', '#': '#', '_': '_', '$': '$', '{': '{', '}': '}', '|': '‖',
};
// upright names (\sin x)
const TEX_FN = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'coth', 'exp', 'log', 'ln', 'lg', 'lim', 'liminf', 'limsup', 'sup', 'inf', 'max', 'min', 'det', 'dim', 'ker', 'deg', 'gcd', 'arg', 'Pr', 'hom', 'injlim', 'projlim', 'bmod']);
// accents over (or under) one argument: the character MathML puts in <mo>
const TEX_ACC = { hat: 'ˆ', widehat: 'ˆ', check: 'ˇ', widecheck: 'ˇ', tilde: '˜', widetilde: '˜', bar: '¯', overline: '¯', vec: '→', overrightarrow: '→', overleftarrow: '←', dot: '˙', ddot: '¨', acute: '´', grave: '`', breve: '˘', mathring: '˚', underline: '_' };
// commands without effect on what an equation says
const TEX_NOP = new Set(['displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle', 'limits', 'nolimits', 'nonumber', 'notag', 'left', 'right', 'middle', 'big', 'Big', 'bigg', 'Bigg', 'bigl', 'bigr', 'Bigl', 'Bigr', 'biggl', 'biggr', 'Biggl', 'Biggr', 'bigm', 'Bigm', 'biggm', 'Biggm',
  'quad', 'qquad', 'enspace', 'thinspace', 'medspace', 'thickspace', 'negthinspace', 'negmedspace', 'negthickspace', 'allowbreak', 'nobreak', 'relax', 'protect', 'mathstrut', 'strut', 'centering', 'small', 'footnotesize', 'scriptsize', 'normalsize', 'large', 'Large',
  'boldmath', 'unboldmath', 'nolinebreak', 'newline', 'linebreak', 'hfill', 'hfil', 'vfill', 'noindent', 'cr', 'hline', 'midrule', 'toprule', 'bottomrule', 'nulldelimiterspace', 'mathchoice', 'smash']);
// commands whose arguments are dropped
const TEX_DROP1 = new Set(['label', 'tag', 'hspace', 'vspace', 'hphantom', 'vphantom', 'phantom', 'color', 'kern', 'mkern', 'hskip', 'mskip', 'eqref', 'ref', 'cite', 'setlength', 'rule', 'raisebox']);
// commands whose one argument is kept as it is
const TEX_KEEP1 = new Set(['proofedit', 'proofeditred', 'hl', 'ensuremath', 'boxed', 'cancel', 'bcancel', 'xcancel', 'mathop', 'mathbin', 'mathrel', 'mathord', 'mathopen', 'mathclose', 'mathpunct', 'mathinner', 'text0', 'hbox0', 'underset0']);
// font commands: the letters' style (the same fields linMml sets from mathvariant)
const TEX_FONT = {
  mathrm: { it: false, v: 'normal' }, mathup: { it: false, v: 'normal' }, operatorname: { it: false, v: 'normal' }, mathit: { it: true, v: 'normal' }, mathbf: { it: false, b: true, v: 'normal' },
  boldsymbol: { it: null, b: true, v: 'normal' }, bm: { it: null, b: true, v: 'normal' }, mathbfit: { it: true, b: true, v: 'normal' }, mathnormal: { it: null, v: 'normal' },
  mathcal: { it: false, v: 'script' }, mathscr: { it: false, v: 'script' }, mathbb: { it: false, v: 'double-struck', nob: true }, mathds: { it: false, v: 'double-struck', nob: true }, mathbbm: { it: false, v: 'double-struck', nob: true },
  mathfrak: { it: false, v: 'fraktur' }, mathsf: { it: false, v: 'sans-serif' }, mathtt: { it: false, v: 'monospace' }, mathsfit: { it: true, v: 'sans-serif' },
};
// text-mode commands inside math: their letters are text, not variables (MathML <mtext>)
const TEX_TEXT = { text: {}, textrm: {}, textnormal: {}, mbox: {}, hbox: {}, textup: {}, textmd: {}, textsf: {}, texttt: {}, textit: { it: true }, emph: { it: true }, textsl: { it: true }, textbf: { b: true }, intertext: {}, shortintertext: {} };
const TEX_MAT = { matrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], smallmatrix: ['', ''], array: ['', ''], subarray: ['', ''],
  cases: ['{', ''], dcases: ['{', ''], rcases: ['', '}'], 'cases*': ['{', ''], aligned: ['', ''], alignedat: ['', ''], gathered: ['', ''], split: ['', ''], 'pmatrix*': ['(', ')'], 'bmatrix*': ['[', ']'], tabular: ['', ''] };
const TEX_DISPLAY = /^(equation|align|gather|multline|eqnarray|flalign|alignat|displaymath|math|dmath|IEEEeqnarray)\*?$/;

// a {group} starting at s[i] === '{': its end index (the matching '}')
function texGroupEnd(s, i) { let d = 0; for (let k = i; k < s.length; k++) { const c = s[k]; if (c === '\\') { k++; continue; } if (c === '{') d++; else if (c === '}') { d--; if (!d) return k; } } return s.length - 1; }
// comments out; “\%” stays
function texStripComments(s) { return s.replace(/(^|[^\\])((?:\\\\)*)%[^\n]*/g, '$1$2'); }

// macros the author defines (\newcommand, \renewcommand, \def, \DeclareMathOperator), expanded before reading
function texMacros(src) {
  const M = new Map();
  const re = /\\(newcommand|renewcommand|providecommand|DeclareRobustCommand|DeclareMathOperator|def)\*?\s*/g; let m;
  while ((m = re.exec(src))) {
    let i = re.lastIndex, name = '';
    if (src[i] === '{') { const e = texGroupEnd(src, i); name = src.slice(i + 1, e).trim(); i = e + 1; } else { const n = src.slice(i).match(/^\\([A-Za-z]+|.)/); if (!n) continue; name = n[0]; i += n[0].length; }
    if (!/^\\[A-Za-z]+$/.test(name)) continue;
    let nargs = 0, opt = null;
    if (m[1] === 'def') { const a = src.slice(i).match(/^(#\d)*/); nargs = a[0].length / 2; i += a[0].length; }
    else if (m[1] !== 'DeclareMathOperator') {
      while (/\s/.test(src[i] || '')) i++;
      const a = src.slice(i).match(/^\[(\d)\]/); if (a) { nargs = Number(a[1]); i += a[0].length; }
      const o = src.slice(i).match(/^\[([^\]]*)\]/); if (o) { opt = o[1]; i += o[0].length; }
    }
    while (/\s/.test(src[i] || '')) i++;
    if (src[i] !== '{') continue;
    const e = texGroupEnd(src, i); let body = src.slice(i + 1, e);
    if (m[1] === 'DeclareMathOperator') body = '\\operatorname{' + body + '}';
    const nm = name.slice(1);
    // the journal class's own commands and those that only change the layout are not worth expanding
    if (/includegraphics|^the|^ps@|^fnum@|^@/.test(nm)) continue;
    M.set(nm, { nargs, opt, body });
    re.lastIndex = e + 1;
  }
  return M;
}
function texExpand(s, M, depth = 0) {
  if (!M.size || depth > 8) return s;
  let out = '', i = 0, hit = false;
  while (i < s.length) {
    const c = s[i];
    if (c !== '\\') { out += c; i++; continue; }
    const n = s.slice(i).match(/^\\([A-Za-z]+|.)/); const name = n ? n[1] : '';
    const def = M.get(name);
    if (!def || !/^[A-Za-z]+$/.test(name)) { out += n ? n[0] : c; i += n ? n[0].length : 1; continue; }
    i += n[0].length; hit = true;
    const args = [];
    let k = 0;
    if (def.opt !== null) { const o = s.slice(i).match(/^\s*\[([^\]]*)\]/); if (o) { args.push(o[1]); i += o[0].length; } else args.push(def.opt); k = 1; }
    for (; k < def.nargs; k++) {
      while (/\s/.test(s[i] || '')) i++;
      if (s[i] === '{') { const e = texGroupEnd(s, i); args.push(s.slice(i + 1, e)); i = e + 1; }
      else if (s[i] === '\\') { const a = s.slice(i).match(/^\\([A-Za-z]+|.)/); args.push(a[0]); i += a[0].length; }
      else { args.push(s[i] || ''); i++; }
    }
    // a space after a command name ends it; keep the next letter apart from the expansion
    out += def.body.replace(/#(\d)/g, (_, d) => args[Number(d) - 1] ?? '') + (/^[A-Za-z]/.test(s[i] || '') ? ' ' : '');
  }
  return hit ? texExpand(out, M, depth + 1) : out;
}

// one equation's source → linear items { c, it, b, v } and structure markers { c, mk: true } (as linMml)
function linTex(src, M, bold) {
  const s = texExpand(src, M || new Map());
  const unknown = new Set();
  // atoms keep their scripts until the end of the run
  function readStr(str, st) {
    const out = []; let atoms = []; // { base: [], sub: null|[], sup: null|[] }
    const flush = () => { atoms.forEach(a => { a.base.forEach(x => out.push(x)); if (a.sub) { out.push({ c: '_{', mk: true }); a.sub.forEach(x => out.push(x)); out.push({ c: '}', mk: true }); } if (a.sup) { out.push({ c: '^{', mk: true }); a.sup.forEach(x => out.push(x)); out.push({ c: '}', mk: true }); } }); atoms = []; };
    const atom = base => atoms.push({ base, sub: null, sup: null });
    const ch = (c, extra) => { const L = /\p{L}/u.test(c); return { c, it: L ? (st.it == null ? (st.text ? false : !(/[Α-Ω]/.test(c) && c.length === 1) && !/^[ℓℏ℘ℵℶ∂]$/.test(c)) : st.it) : null, b: !!st.b, v: st.text ? undefined : (st.v || 'normal'), ...(extra || {}) }; };
    const rd = new TexReader(str);
    while (!rd.end()) {
      const c = rd.s[rd.i];
      if (/\s/.test(c) || c === '~' || c === '&') { rd.i++; continue; }
      if (c === '{') { const g = rd.group(); atom(readStr(g, st)); continue; }
      if (c === '}') { rd.i++; continue; }
      if (c === '^' || c === '_') {
        rd.i++; const g = rd.arg(); const L = readStr(g, { ...st, text: false });
        if (!atoms.length) atom([]);
        const a = atoms[atoms.length - 1]; const k = c === '_' ? 'sub' : 'sup';
        if (a[k]) { atom([]); atoms[atoms.length - 1][k] = L; } else a[k] = L;
        continue;
      }
      if (c === "'") { let n = 0; while (rd.s[rd.i] === "'") { n++; rd.i++; } const P = ['′', '″', '‴'][Math.min(n, 3) - 1]; if (!atoms.length) atom([]); const a = atoms[atoms.length - 1]; (a.sup || (a.sup = [])).push(ch(P)); continue; }
      if (c === '$') { rd.i++; continue; }
      if (c !== '\\') {
        rd.i++;
        if (st.text) { atom([ch(c)]); continue; }
        if (/[0-9.]/.test(c)) { atom([{ c, it: null, b: !!st.b, v: st.v || 'normal' }]); continue; }
        atom([ch(c === '*' ? '∗' : c === '-' ? '−' : c)]); continue;
      }
      const name = rd.cmd();
      if (name === '\\') { flush(); out.push({ c: ';', mk: true, row: true }); rd.opt(); continue; }
      if (/^[,;:! >]$/.test(name) || name === ' ') continue;
      if (TEX_NOP.has(name)) { if (/^(left|right|middle|big|Big|bigg|Bigg)[lrm]?$/.test(name)) { rd.ws(); if (rd.s[rd.i] === '.') rd.i++; } continue; }
      if (TEX_DROP1.has(name)) { if (name === 'raisebox') { rd.arg(); rd.opt(); rd.opt(); atom(readStr(rd.arg(), st)); continue; } if (name === 'rule' || name === 'setlength') { rd.opt(); rd.arg(); rd.arg(); continue; } if (/^(kern|mkern|hskip|mskip)$/.test(name)) { rd.ws(); const m = rd.s.slice(rd.i).match(/^-?[\d.]+\s*[a-z]{2}/); if (m) rd.i += m[0].length; continue; } rd.arg(); continue; }
      if (TEX_KEEP1.has(name)) { atom(readStr(rd.arg(), st)); continue; }
      if (name === 'textcolor' || name === 'colorbox') { rd.arg(); atom(readStr(rd.arg(), st)); continue; }
      if (name === 'not') { const nx = readStr(rd.arg(), st); const map = { '=': '≠', '∈': '∉', '<': '≮', '>': '≯', '≤': '≰', '≥': '≱', '⊂': '⊄', '⊆': '⊈', '∣': '∤', '≡': '≢', '∼': '≁' }; const k = nx.length === 1 && map[nx[0].c]; atom(k ? [ch(k)] : nx); continue; }
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac' || name === 'cfrac') { if (name === 'cfrac') rd.opt(); const a = readStr(rd.arg(), st), b = readStr(rd.arg(), st); atom([{ c: 'frac{', mk: true }, ...a, { c: '}{', mk: true }, ...b, { c: '}', mk: true }]); continue; }
      if (name === 'binom' || name === 'dbinom' || name === 'tbinom') { const a = readStr(rd.arg(), st), b = readStr(rd.arg(), st); atom([ch('('), { c: 'stk{', mk: true }, ...a, { c: '}{', mk: true }, ...b, { c: '}', mk: true }, ch(')')]); continue; }
      if (name === 'sqrt') { const o = rd.opt(); const a = readStr(rd.arg(), st); atom(o != null ? [ch('√'), { c: '[', mk: true }, ...readStr(o, st), { c: ']', mk: true }, { c: '{', mk: true }, ...a, { c: '}', mk: true }] : [ch('√'), { c: '{', mk: true }, ...a, { c: '}', mk: true }]); continue; }
      if (name === 'overset' || name === 'stackrel' || name === 'underset') { const top = readStr(rd.arg(), st), base = readStr(rd.arg(), st); atom([...base, { c: name === 'underset' ? '_{' : '^{', mk: true }, ...top, { c: '}', mk: true }]); continue; }
      if (name === 'overbrace' || name === 'underbrace') { const g = readStr(rd.arg(), st); const t = name === 'overbrace' ? '⏞' : '⏟'; atom([{ c: 'grp' + t + '{', mk: true }, ...g, { c: '}', mk: true }]); continue; }
      if (TEX_ACC[name]) { const base = readStr(rd.arg(), st); const o = []; xAccent(o, base, name === 'underline' ? '̲' : TEX_ACC[name]); atom(o); continue; }
      if (TEX_FONT[name]) { if (name === 'operatorname' || name === 'operatorname*') rd.s[rd.i] === '*' && rd.i++; const f = TEX_FONT[name]; atom(readStr(rd.arg(), { ...st, ...f, it: f.it === null ? st.it : f.it, b: f.nob ? false : f.b || st.b })); continue; }
      if (name === 'operatorname*') { atom(readStr(rd.arg(), { ...st, ...TEX_FONT.operatorname })); continue; }
      if (TEX_TEXT[name]) { const f = TEX_TEXT[name]; atom(readStr(rd.arg(), { ...st, text: true, it: f.it || false, b: f.b || st.b })); continue; }
      if (TEX_FN.has(name)) { atom([...name.replace('bmod', 'mod')].map(c => ({ c, it: false, b: !!st.b, v: 'normal' }))); continue; }
      if (name === 'pmod') { const a = readStr(rd.arg(), st); atom([ch('('), ...[...'mod'].map(c => ({ c, it: false, b: false, v: 'normal' })), ...a, ch(')')]); continue; }
      if (name === 'begin') {
        const env = rd.arg().trim(); const body = rd.envBody(env);
        let b = body; if (env === 'array' || env === 'subarray' || env === 'alignedat' || env === 'tabular') { const r = new TexReader(b); r.ws(); if (r.s[r.i] === '{' || /^alignedat/.test(env)) { r.arg(); b = b.slice(r.i); } }
        if (/\*$/.test(env) && /matrix/.test(env)) { const r = new TexReader(b); r.opt(); b = b.slice(r.i); }
        const f = TEX_MAT[env] || ['', ''];
        const rows = readStr(b, st);
        // a trailing \\ makes no row
        while (rows.length && rows[rows.length - 1].row) rows.pop();
        atom([...(f[0] ? [ch(f[0])] : []), { c: 'mat{', mk: true }, ...rows, { c: '}', mk: true }, ...(f[1] ? [ch(f[1])] : [])]);
        continue;
      }
      if (name === 'end') { rd.arg(); continue; }
      // old-style switches (\rm, \bf …) change the rest of the group
      const SW = { rm: TEX_FONT.mathrm, bf: TEX_FONT.mathbf, it: TEX_FONT.mathit, cal: TEX_FONT.mathcal, sf: TEX_FONT.mathsf, tt: TEX_FONT.mathtt, mit: TEX_FONT.mathit, bm: null };
      if (SW[name] !== undefined && SW[name]) { st = { ...st, ...SW[name], b: !!SW[name].b }; continue; }
      // upright Greek (upgreek: \upmu, \upalpha …)
      if (/^up[a-z]+$/i.test(name) && TEX_SYM[name.slice(2)] && /[α-ωΑ-Ω]/.test(TEX_SYM[name.slice(2)])) { atom([{ ...ch(TEX_SYM[name.slice(2)]), it: false }]); continue; }
      if (name === 'textmu' || name === 'micro') { atom([{ ...ch('μ'), it: false }]); continue; }
      if (TEX_SYM[name] !== undefined) { const v = TEX_SYM[name]; atom([ch(v)]); continue; }
      if (name === '(' || name === ')' || name === '[' || name === ']') continue;
      // anything else: not known, the equation is left out rather than reported wrongly
      unknown.add(name); atom([{ c: '\\' + name, it: null, opq: true }]);
    }
    flush();
    return out;
  }
  const L = readStr(s, { it: null, b: !!bold, v: 'normal' });
  return { lin: L, unknown: [...unknown] };
}
class TexReader {
  constructor(s) { this.s = s; this.i = 0; }
  end() { return this.i >= this.s.length; }
  ws() { while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++; }
  cmd() { const m = this.s.slice(this.i).match(/^\\([A-Za-z]+\*?|.)/); if (!m) { this.i++; return ''; } this.i += m[0].length; let n = m[1]; if (/\*$/.test(n) && !/^(operatorname\*)$/.test(n) && !TEX_MAT[n]) n = n.slice(0, -1); return n; }
  group() { const e = texGroupEnd(this.s, this.i); const g = this.s.slice(this.i + 1, e); this.i = e + 1; return g; }
  arg() { this.ws(); const c = this.s[this.i]; if (c === undefined) return ''; if (c === '{') return this.group(); if (c === '\\') { const m = this.s.slice(this.i).match(/^\\([A-Za-z]+|.)/); this.i += m[0].length; return m[0]; } this.i++; return c; }
  opt() { const j = this.i; this.ws(); if (this.s[this.i] !== '[') { this.i = j; return null; } let d = 0; for (let k = this.i; k < this.s.length; k++) { const c = this.s[k]; if (c === '{') d++; else if (c === '}') d--; else if (c === ']' && !d) { const g = this.s.slice(this.i + 1, k); this.i = k + 1; return g; } } this.i = j; return null; }
  envBody(env) { const open = '\\begin{' + env + '}', close = '\\end{' + env + '}'; let d = 1, k = this.i; while (k < this.s.length) { if (this.s.startsWith(open, k)) { d++; k += open.length; continue; } if (this.s.startsWith(close, k)) { d--; if (!d) { const b = this.s.slice(this.i, k); this.i = k + close.length; return b; } k += close.length; continue; } k++; } const b = this.s.slice(this.i); this.i = this.s.length; return b; }
}

// the .tex → its equations in reading order: { kind: 'display'|'inline', src, line, numbered }
function texEquations(texText) {
  const raw = String(texText || '');
  const src = texStripComments(raw);
  const M = texMacros(src.slice(0, Math.max(0, src.indexOf('\\begin{document}')) || src.length));
  // MDPI's template has the title and abstract before \begin{document}: start at \Title (or the document)
  let i0 = src.search(/\\Title\s*\{/); if (i0 < 0) i0 = src.indexOf('\\begin{document}'); if (i0 < 0) i0 = 0;
  const lineAt = (() => { const nl = []; for (let k = 0; k < src.length; k++) if (src[k] === '\n') nl.push(k); return p => { let lo = 0, hi = nl.length; while (lo < hi) { const m = (lo + hi) >> 1; if (nl[m] < p) lo = m + 1; else hi = m; } return lo + 1; }; })();
  const eqs = [];
  let i = i0;
  const S = src;
  while (i < S.length) {
    const c = S[i];
    if (c === '\\') {
      if (S.startsWith('\\begin{', i)) {
        const m = S.slice(i).match(/^\\begin\{([^}]+)\}/); const env = m[1];
        if (TEX_DISPLAY.test(env)) {
          const r = new TexReader(S); r.i = i + m[0].length; const body = r.envBody(env);
          eqs.push({ kind: 'display', env, src: body, line: lineAt(i), numbered: !/\*$/.test(env) && !/displaymath|^math$/.test(env) });
          i = r.i; continue;
        }
        // text that is not article text
        if (/^(verbatim|lstlisting|comment|tikzpicture)\*?$/.test(env)) { const r = new TexReader(S); r.i = i + m[0].length; r.envBody(env); i = r.i; continue; }
        i += m[0].length; continue;
      }
      if (S.startsWith('\\[', i)) { const e = S.indexOf('\\]', i + 2); if (e > 0) { eqs.push({ kind: 'display', env: '\\[', src: S.slice(i + 2, e), line: lineAt(i), numbered: false }); i = e + 2; continue; } }
      if (S.startsWith('\\(', i)) { const e = S.indexOf('\\)', i + 2); if (e > 0) { eqs.push({ kind: 'inline', src: S.slice(i + 2, e), line: lineAt(i) }); i = e + 2; continue; } }
      // the definitions of macros hold no equation of the article
      const d = S.slice(i).match(/^\\(newcommand|renewcommand|providecommand|def|DeclareMathOperator|url|href|includegraphics|label|ref|cite)\b\*?/);
      if (d) { i += d[0].length; const r = new TexReader(S); r.i = i; if (d[1] === 'def') { const n = S.slice(i).match(/^\s*\\[A-Za-z]+(#\d)*/); if (n) r.i += n[0].length; } else if (/command|Declare/.test(d[1])) { r.arg(); r.opt(); r.opt(); } r.arg(); if (d[1] === 'href') r.arg(); i = r.i; continue; }
      i += 2; continue;
    }
    if (c === '$') {
      const dbl = S[i + 1] === '$';
      const open = dbl ? 2 : 1; let k = i + open;
      while (k < S.length) { if (S[k] === '\\') { k += 2; continue; } if (S[k] === '$') break; k++; }
      if (k >= S.length) break;
      // \boldmath before it in the same group (a bold table head: \boldmath{$p_N$}, drones-4610788)
      let d = 0, q = i - 1, top = '', opener = false; for (; q >= 0 && i - q < 240; q--) { const cq = S[q]; if (cq === '}') { d++; continue; } if (cq === '{') { if (!d) { opener = true; break; } d--; continue; } if (d) continue; if (cq === '&' || cq === '\n' && S[q - 1] === '\n') break; top = cq + top; }
      const bold = /\\boldmath\b/.test(top) || (opener && /\\boldmath\s*$/.test(S.slice(Math.max(0, q - 12), q)));
      eqs.push({ kind: dbl ? 'display' : 'inline', env: dbl ? '$$' : '$', src: S.slice(i + open, k), line: lineAt(i), numbered: false, bold });
      i = k + open; continue;
    }
    i++;
  }
  eqs.forEach(e => { const r = linTex(e.src, M, e.bold); e.lin = r.lin; e.unknown = r.unknown; });
  return eqs;
}

/* ---- .tex equations ↔ XML MathML ---- */
// letters written as math alphanumeric characters (𝒜, 𝐱, ℝ) → the letter and its style, so that 𝒜 and
// <mi mathvariant="script">A</mi> read the same on both sides
const TEX_ALNUM = (() => {
  const R = [[0x1D400, 'normal', 1, 0], [0x1D434, 'normal', 0, 1], [0x1D468, 'normal', 1, 1], [0x1D49C, 'script', 0, 0], [0x1D4D0, 'script', 1, 0], [0x1D504, 'fraktur', 0, 0], [0x1D538, 'double-struck', 0, 0],
    [0x1D56C, 'fraktur', 1, 0], [0x1D5A0, 'sans-serif', 0, 0], [0x1D5D4, 'sans-serif', 1, 0], [0x1D608, 'sans-serif', 0, 1], [0x1D63C, 'sans-serif', 1, 1], [0x1D670, 'monospace', 0, 0]];
  const G = [[0x1D6A8, 'normal', 1, 0], [0x1D6E2, 'normal', 0, 1], [0x1D71C, 'normal', 1, 1], [0x1D756, 'sans-serif', 1, 0], [0x1D790, 'sans-serif', 1, 1]];
  const D = [[0x1D7CE, 'normal', 1], [0x1D7D8, 'double-struck', 0], [0x1D7E2, 'sans-serif', 0], [0x1D7EC, 'sans-serif', 1], [0x1D7F6, 'monospace', 0]];
  const LL = { 'ℂ': ['C', 'double-struck'], 'ℍ': ['H', 'double-struck'], 'ℕ': ['N', 'double-struck'], 'ℙ': ['P', 'double-struck'], 'ℚ': ['Q', 'double-struck'], 'ℝ': ['R', 'double-struck'], 'ℤ': ['Z', 'double-struck'],
    'ℬ': ['B', 'script'], 'ℰ': ['E', 'script'], 'ℱ': ['F', 'script'], 'ℋ': ['H', 'script'], 'ℐ': ['I', 'script'], 'ℒ': ['L', 'script'], 'ℳ': ['M', 'script'], 'ℛ': ['R', 'script'], 'ℯ': ['e', 'script'], 'ℊ': ['g', 'script'], 'ℴ': ['o', 'script'],
    'ℭ': ['C', 'fraktur'], 'ℌ': ['H', 'fraktur'], 'ℑ': ['I', 'fraktur'], 'ℜ': ['R', 'fraktur'], 'ℨ': ['Z', 'fraktur'], 'ℎ': ['h', 'normal', 0, 1] };
  return ch => {
    if (LL[ch]) { const [c, v, b, it] = LL[ch]; return { c, v, b: !!b, it: it === undefined ? false : !!it }; }
    const cp = ch.codePointAt(0); if (cp < 0x1D400 || cp > 0x1D7FF) return null;
    for (const [s, v, b] of D) if (cp >= s && cp < s + 10) return { c: String(cp - s), v, b: !!b, it: null };
    for (const [s, v, b, it] of G) if (cp >= s && cp < s + 58) { const g = ch.normalize('NFKC'); return { c: g, v, b: !!b, it: !!it }; }
    for (const [s, v, b, it] of R) if (cp >= s && cp < s + 52) { const g = ch.normalize('NFKC'); return { c: g, v, b: !!b, it: v === 'normal' || v === 'sans-serif' ? !!it : false }; }
    return null;
  };
})();
// look-alikes that MDPI's XML writes its own way and that TeX sets the same: \| ‖ and ∥, \cdot ⋅ and ·, * ∗ and *,
// \cdots ⋯ and … (drones-4610788: the XML has ∥, ·, *, … for all of them)
const TEX_FOLD = { '∥': '‖', '·': '⋅', '*': '∗', '⋯': '…', '∣': '|', '〈': '⟨', '〉': '⟩' };
function texNormLin(L) {
  let A = L.map(x => { if (x.mk || !x.c) return x; const a = [...x.c].length === 1 && TEX_ALNUM(x.c); const y = a ? { ...x, c: a.c, v: a.v, b: a.b || x.b, it: a.it } : x; const f = TEX_FOLD[y.c]; return f ? { ...y, c: f } : y; });
  // the whole equation as one table (align, aligned, a MathML <mtable> for the lines): the lines' text only
  for (let n = 0; n < 3; n++) {
    const F = A.filter(x => !(x.mk && x.c === ' '));
    if (!(F.length > 1 && F[0].mk && F[0].c === 'mat{' && F[F.length - 1].mk && F[F.length - 1].c === '}')) break;
    let d = 0, whole = true; for (let k = 0; k < F.length; k++) { const x = F[k]; if (x.mk && /\{$/.test(x.c)) d++; if (x.mk && /^\}/.test(x.c)) { d--; if (!d && k < F.length - 1) { whole = false; break; } } if (x.mk && x.c === '}{') d++; }
    if (!whole) break;
    d = 0; const B = [];
    F.forEach((x, k) => { if (k === 0 || k === F.length - 1) return; if (x.mk && /\{$/.test(x.c)) d++; if (x.mk && /^\}/.test(x.c)) d--; if (x.mk && x.c === '}{') d++; if (d === 0 && x.mk && x.c === ';') return; B.push(x); });
    A = B;
  }
  // lines of an align/gather at the top: their text only (the XML may write them as one <mtable>, unwrapped above)
  { let d = 0; A = A.filter(x => { if (x.mk && x.c === '}{') return true; if (x.mk && /\{$/.test(x.c)) d++; else if (x.mk && /^\}/.test(x.c)) d--; return !(d === 0 && x.mk && x.c === ';'); }); }
  return A;
}
// tables inside an equation without their rows (a TeX array the XML writes as a row of parts, or the other way round)
function texStripMat(L) { const out = []; const st = []; L.forEach(x => { if (x.mk && /\{$/.test(x.c)) { st.push(x.c === 'mat{'); if (x.c !== 'mat{') out.push(x); return; } if (x.mk && x.c === '}{') { out.push(x); return; } if (x.mk && /^\}/.test(x.c)) { const m = st.pop(); if (!m) out.push(x); return; } if (x.mk && x.c === ';' && st.length && st[st.length - 1]) return; out.push(x); }); return out; }
const texKey = L => xLinStr(xLinNorm(texStripMat(L)));
const texBigrams = s => { const m = new Map(); const a = [...s]; for (let k = 0; k + 1 < a.length; k++) { const g = a[k] + a[k + 1]; m.set(g, (m.get(g) || 0) + 1); } return m; };
function texSim(a, b) { if (a === b) return 1; const A = texBigrams(a), B = texBigrams(b); let n = 0, na = 0, nb = 0; A.forEach(v => na += v); B.forEach(v => nb += v); A.forEach((v, g) => { n += Math.min(v, B.get(g) || 0); }); return na + nb ? 2 * n / (na + nb) : 0; }

// pair the .tex equations with the XML's, in order: same text first, then the most alike in each gap
function texPair(T, X, minSim) {
  const ops = xDiffKeys(T.map(t => t.key), X.map(x => x.key));
  const pairs = []; let gT = [], gX = [];
  const flush = () => {
    let j0 = 0;
    gT.forEach(t => { let best = -1, bs = minSim; for (let j = j0; j < gX.length && j < j0 + 6; j++) { const s = texSim(t.key, gX[j].key); if (s > bs) { bs = s; best = j; } } if (best >= 0) { pairs.push({ t, x: gX[best], same: false }); j0 = best + 1; } else t.unpaired = true; });
    gT = []; gX = [];
  };
  ops.forEach(op => { if (op[0] === '=') { flush(); pairs.push({ t: T[op[1]], x: X[op[2]], same: true }); } else if (op[0] === '-') gT.push(T[op[1]]); else gX.push(X[op[2]]); });
  flush();
  return pairs;
}

// texText: the .tex; X: the parsed XML; xlineOf: element → line. Returns findings in the shape comparePdf uses.
function texCompare(texText, X, xlineOf) {
  const eqs = texEquations(texText);
  const stat = { texDisp: 0, texInline: 0, xmlDisp: 0, xmlInline: 0, paired: 0, skipped: 0, unknown: [] };
  const T = { display: [], inline: [] };
  eqs.forEach(e => {
    const L = texNormLin(e.lin);
    if (e.kind === 'display') stat.texDisp++; else stat.texInline++;
    if (!L.some(x => !x.mk)) return;
    T[e.kind].push({ ...e, L, key: texKey(L) });
  });
  const XQ = { display: [], inline: [] };
  X.querySelectorAll('disp-formula, inline-formula').forEach(f => {
    const m = [...f.getElementsByTagNameNS(MMLNS, 'math')][0]; if (!m) return;
    // an inline formula inside a display one is part of it
    if (f.localName === 'inline-formula' && f.parentNode && f.parentNode.closest && f.parentNode.closest('disp-formula')) return;
    const L = texNormLin(linMml(m));
    const lab = f.localName === 'disp-formula' ? ((f.getElementsByTagName('label')[0] || {}).textContent || '').trim() : '';
    const k = f.localName === 'disp-formula' ? 'display' : 'inline';
    if (k === 'display') stat.xmlDisp++; else stat.xmlInline++;
    XQ[k].push({ el: f, math: m, L, key: texKey(L), lbl: lab });
  });
  // a display formula the XML keeps inline (or the other way round) still pairs, with what is left over
  // an align (gather …) with a number on each line: MDPI's XML makes each line its own <disp-formula>, unless the XML
  // keeps the whole as one formula (photonics-4696570: Equations (1) and (2) in one align)
  const topRows = lin => { const rows = []; let cur = [], d = 0; lin.forEach(x => { if (x.mk && x.c === '}{') { cur.push(x); return; } if (x.mk && /\{$/.test(x.c)) d++; else if (x.mk && /^\}/.test(x.c)) d--; if (d === 0 && x.mk && x.c === ';') { rows.push(cur); cur = []; } else cur.push(x); }); rows.push(cur); return rows.filter(r => r.some(x => !x.mk)); };
  { const xKeys = new Set(XQ.display.map(x => x.key)); const out = [];
    T.display.forEach(t => {
      const rows = /^(align|gather|eqnarray|flalign|alignat)$/.test(t.env || '') ? topRows(t.lin) : [];
      if (rows.length < 2 || xKeys.has(t.key)) { out.push(t); return; }
      rows.forEach(r => { const L = texNormLin(r); out.push({ ...t, L, key: texKey(L), row: true }); });
    });
    T.display = out; }
  const items = [];
  const doPairs = (kind, minSim) => texPair(T[kind], XQ[kind], minSim);
  const P1 = doPairs('display', 0.45), P2 = doPairs('inline', 0.6);
  // equations in another order (the XML keeps figure captions at the end): the same text anywhere, then the most alike
  const globalPass = (kind, P, minSim) => {
    const usedX = new Set(P.map(p => p.x)), usedT = new Set(P.map(p => p.t));
    const lT = T[kind].filter(t => !usedT.has(t)), lX = XQ[kind].filter(x => !usedX.has(x));
    lT.forEach(t => { const x = lX.find(x => !usedX.has(x) && x.key === t.key); if (x) { usedX.add(x); usedT.add(t); t.unpaired = false; P.push({ t, x, same: true }); } });
    if (minSim < 1) lT.filter(t => !usedT.has(t) && [...t.key].length >= 6).forEach(t => {
      let best = null, bs = minSim, second = 0; lX.forEach(x => { if (usedX.has(x)) return; const s = texSim(t.key, x.key); if (s > bs) { second = bs; bs = s; best = x; } else if (s > second) second = s; });
      if (best && bs - second > 0.1) { usedX.add(best); usedT.add(t); t.unpaired = false; P.push({ t, x: best, same: false }); }
    });
  };
  globalPass('display', P1, 0.8); globalPass('inline', P2, 0.85);
  // one TeX display split into several XML formulas (an align with a number on each line): its lines one by one
  T.display.filter(t => t.unpaired && t.L.length).forEach(t => {
    const rows = []; let cur = []; let d = 0;
    t.lin.forEach(x => { if (x.mk && /\{$/.test(x.c)) d++; if (x.mk && /^\}/.test(x.c)) d--; if (x.mk && x.c === '}{') d++; if (x.mk && x.c === ';' && d <= 1) { rows.push(cur); cur = []; } else cur.push(x); });
    rows.push(cur);
    if (rows.length < 2) return;
    const used = new Set(P1.map(p => p.x));
    const left = XQ.display.filter(x => !used.has(x));
    rows.forEach(r => { const L = texNormLin(r.filter(x => !(x.mk && /^mat\{$/.test(x.c)))); const key = texKey(L); let best = null, bs = 0.6; left.forEach(x => { if (used.has(x)) return; const s = texSim(key, x.key); if (s > bs) { bs = s; best = x; } }); if (best) { used.add(best); P1.push({ t: { ...t, L, key }, x: best, same: key === best.key }); } });
  });
  [...P1, ...P2].forEach(({ t, x }) => {
    stat.paired++;
    if (t.unknown.length) { stat.skipped++; t.unknown.forEach(u => { if (!stat.unknown.includes(u)) stat.unknown.push(u); }); return; }
    let r = xCmpLin(t.L, x.L, {});
    const xl = xlineOf(x.math) || xlineOf(x.el);
    const base = { lbl: x.lbl, texLine: t.line, xline: xl, inline: t.kind === 'inline', where: 'tex', texSrc: t.src.replace(/\s+/g, ' ').trim() };
    // the same text in another number of lines: a table (cases, matrix, aligned lines) whose rows differ
    if (r && r.text) {
      const noRow = L => xLinStr(xLinNorm(L).filter(z => !(z.mk && z.c === ';')));
      if (noRow(t.L) === noRow(x.L)) {
        const rows = L => { const n = []; const st = []; xLinNorm(L).forEach(z => { if (z.mk && z.c === '}{') return; if (z.mk && z.c === 'mat{') { st.push(n.length); n.push(1); return; } if (z.mk && /\{$/.test(z.c)) { st.push(-1); return; } if (z.mk && /^\}/.test(z.c) && z.c !== '}{') { st.pop(); return; } if (z.mk && z.c === ';' && st.length && st[st.length - 1] >= 0) n[st[st.length - 1]]++; }); return n; };
        const a = rows(t.L), b = rows(x.L);
        items.push({ ...base, kind: 'xmathrows', from: a.join('/'), to: b.join('/'), xline: xlineOf(x.el.getElementsByTagNameNS(MMLNS, 'mtable')[0]) || xl });
        r = xCmpLin(t.L.filter(z => !(z.mk && z.c === ';')), x.L.filter(z => !(z.mk && z.c === ';')), {});
      } else if (t.key === x.key) r = xCmpLin(texStripMat(t.L), texStripMat(x.L), {});
    }
    if (!r) return;
    if (r.text) items.push({ ...base, kind: 'xmath', from: r.wMid || '∅', to: r.xMid || '∅', ctxA: r.pre, ctxB: r.post, full: r.wa, fullX: r.xb });
    // a letter bold in both and italic only in the TeX (\bm\pi against <mi mathvariant="bold">π</mi>): bold-italic
    const boldIt = r.itW.length && [...x.math.getElementsByTagNameNS(MMLNS, 'mi')].some(e => /^bold$/.test(e.getAttribute('mathvariant') || '') && r.itW.includes((e.textContent || '').trim()));
    if (r.itW.length || r.itX.length || (r.bW || []).length || (r.bX || []).length || r.vD.length) items.push({ ...base, kind: 'xmathfmt', boldIt, itW: r.itW, itX: r.itX, bW: r.bW || [], bX: r.bX || [], vD: r.vD, limD: [], xline: xlineOf(r.el) || xl });
  });
  // a numbered TeX equation the XML lacks
  T.display.filter(t => t.unpaired && !P1.some(p => p.t.line === t.line)).forEach(t => { if (!t.unknown.length) items.push({ kind: 'xmathmiss', where: 'tex', texLine: t.line, xline: null, texSrc: t.src.replace(/\s+/g, ' ').trim(), lbl: '' }); });
  stat.unpairedTex = T.display.concat(T.inline).filter(t => !P1.concat(P2).some(p => p.t.line === t.line && p.t.src === t.src)).length;
  return { items, stat, debug: { T, XQ, P1, P2 } };
}
