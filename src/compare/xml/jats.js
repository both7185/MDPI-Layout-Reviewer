/* ---- XML (JATS) side ---- */
const X_ENT = { nbsp: 160, ndash: 8211, mdash: 8212, lsquo: 8216, rsquo: 8217, ldquo: 8220, rdquo: 8221, hellip: 8230, deg: 176, plusmn: 177, times: 215, micro: 181, minus: 8722, le: 8804, ge: 8805, middot: 183, prime: 8242, Prime: 8243, alpha: 945, beta: 946, gamma: 947, delta: 948, epsilon: 949, mu: 956, pi: 960, sigma: 963, tau: 964, lambda: 955, theta: 952, omega: 969, Delta: 916, Omega: 937, Sigma: 931, copy: 169, reg: 174, trade: 8482, eacute: 233, aacute: 225, iacute: 237, oacute: 243, uacute: 250, ntilde: 241, uuml: 252, ouml: 246, auml: 228, ccedil: 231, thinsp: 8201, ensp: 8194, emsp: 8195, sup2: 178, sup3: 179, frac12: 189, larr: 8592, rarr: 8594, harr: 8596, infin: 8734, asymp: 8776, ne: 8800, equiv: 8801, sum: 8721, radic: 8730, part: 8706, nabla: 8711 };
function xParse(text, lang) {
  let doc = new DOMParser().parseFromString(text, 'application/xml');
  // a file that is not well-formed is read after fixing what can be fixed safely, and each fix is reported (repairs) so it is corrected in the XML
  const repairs = [];
  if (doc.getElementsByTagName('parsererror').length) {
    const lineIn = (str, i) => { let n = 1, k = -1; while ((k = str.indexOf('\n', k + 1)) !== -1 && k < i) n++; return n; };
    const Q = '&#x201[89CDcd];|&#82(?:16|17|20|21);|&[lr][sd]quo;|[‘’“”]';
    // attribute values in curly quotes, written or as entities: display=&#x2019;block&#x2019; → display="block"
    let t2 = text.replace(new RegExp(`(<[A-Za-z_][^<>]*?\\s[\\w:.-]+\\s*=\\s*)(${Q})([^<>"'&]*?)(${Q})`, 'g'), (m, pre, q1, v, q2, i, str) => {
      const at = pre.match(/([\w:.-]+)\s*=\s*$/)[1]; repairs.push({ kind: 'quote', line: lineIn(str, i + pre.length), from: `${at}=${q1}${v}${q2}`, to: `${at}="${v}"` }); return `${pre}"${v}"`; });
    // named entities that XML does not define (&nbsp;, &ndash;): the character itself; unknown names are dropped
    t2 = t2.replace(/&([A-Za-z][A-Za-z0-9]*);/g, (m, n, i, str) => { if (/^(amp|lt|gt|quot|apos)$/.test(n)) return m; repairs.push({ kind: 'entity', line: lineIn(str, i), from: m, to: X_ENT[n] ? `&#x${X_ENT[n].toString(16).toUpperCase().padStart(4, '0')};` : '' }); return X_ENT[n] ? `&#${X_ENT[n]};` : ''; });
    // a bare & that starts no entity: &amp;
    t2 = t2.replace(/&(?![A-Za-z][A-Za-z0-9]*;|#\d+;|#x[0-9A-Fa-f]+;)/g, (m, i, str) => { repairs.push({ kind: 'amp', line: lineIn(str, i), from: str.slice(Math.max(0, i - 8), i + 12).split('\n').find(x => x.includes('&')) || '&', to: '&amp;' }); return '&amp;'; });
    doc = new DOMParser().parseFromString(t2, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) {
      const raw = doc.getElementsByTagName('parsererror')[0].textContent;
      const m = raw.match(/line (\d+) at column (\d+):\s*([^\n]*?)(?:Below is|$)/);
      const src = m ? (text.split('\n')[Number(m[1]) - 1] || '').trim().slice(0, 120) : '';
      const why = m ? (lang === 'en' ? `line ${m[1]}, column ${m[2]}: ${m[3].trim()}` : `บรรทัด ${m[1]} คอลัมน์ ${m[2]}: ${m[3].trim()}`) + (src ? ` (${src})` : '') : raw.slice(0, 160);
      throw new Error(lang === 'en' ? 'Cannot read the XML file (not well-formed) — ' + why : 'อ่านไฟล์ XML ไม่ได้ (XML ไม่ถูกต้อง) — ' + why);
    }
    text = t2;
  }
  // element → line number, by matching start tags in document order (the fixes above add no lines)
  const lines = []; const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^\[>]|\[[\s\S]*?\])*>|<\/[^>]*>|<([A-Za-z_][\w:.\-]*)/g;
  let m, line = 1, last = 0;
  while ((m = re.exec(text)) !== null) { if (!m[1]) continue; for (let k = last; k < m.index; k++) if (text.charCodeAt(k) === 10) line++; last = m.index; lines.push(line); }
  const lineOf = new Map(); const all = doc.getElementsByTagName('*'); for (let k = 0; k < all.length; k++) lineOf.set(all[k], lines[k]);
  return { doc, lineOf, repairs };
}
// the element whose start tag is on a line, or the last one before it
const xElAtLine = (doc, lineOf, line) => { let best = null; for (const e of doc.getElementsByTagName('*')) { const l = lineOf.get(e); if (l == null) continue; if (l <= line) best = e; else break; } return best; };
const xRepairMsg = r => r.kind === 'quote' ? `${r.from} → ${r.to} (straight quotes)`
  : r.kind === 'entity' ? `${r.from} → ${r.to || '&#x…;'} (${r.from} is not defined in XML)`
  : `“&” → &amp; in “${r.from.trim()}”`;
const xEls = (el, name) => el ? [...el.children].filter(c => !name || (name instanceof RegExp ? name.test(c.localName) : c.localName === name)) : [];
const xFirst = (el, name) => xEls(el, name)[0] || null;
const xDesc = (el, name) => el ? [...el.getElementsByTagName(name)] : [];
const X_SKIP = new Set(['fig', 'fig-group', 'table-wrap', 'table-wrap-group', 'fn', 'graphic', 'inline-graphic', 'media', 'object-id', 'alt-text', 'long-desc', 'tex-math', 'supplementary-material', 'permissions', 'counts', 'custom-meta-group', 'institution-id']);
function xStream(node, out, st, opt = {}) {
  if (!node) return;
  // a line break plus indentation between tags is how the XML is laid out, not a space in the text (e.g. <italic>L</italic>⏎ <sub>1</sub> shows L₁)
  if (node.nodeType === 3 && /^[ \t]*[\r\n][\s]*$/.test(node.nodeValue)) return;
  if (node.nodeType === 3 || node.nodeType === 4) { const s = node.nodeValue; const el = node.parentNode; for (const ch of s) out.push({ ch, i: st.i, b: st.b, sup: st.sup, sub: st.sub, u: !!st.u, sc: !!st.sc, ctx: st.ctx, el }); return; }
  if (node.nodeType !== 1) return;
  if (node.namespaceURI === MMLNS) { if (node.localName === 'math') { const nb = !!(st.ctx && st.ctx.ignB); out.push({ atom: true, lin: linMml(node).map(x => nb ? { ...x, math: true, nb } : { ...x, math: true }), math: true, el: node, inline: true }); } return; }
  const ln = node.localName;
  const kids = () => { for (let c = node.firstChild; c; c = c.nextSibling) xStream(c, out, st, opt); };
  const withSt = (o) => { const s2 = { ...st, ...o }; for (let c = node.firstChild; c; c = c.nextSibling) xStream(c, out, s2, opt); };
  if ((ln === 'table-wrap' || ln === 'fig') && !xFirst(node, 'label') && !(node.parentNode && /-group$/.test(node.parentNode.localName))) return xAnonFloat(node, out, st, opt);
  if (X_SKIP.has(ln) && !(opt.keepFloats && /^(fig|table-wrap)$/.test(ln))) return;
  switch (ln) {
    case 'italic': return withSt({ i: true });
    case 'bold': return withSt({ b: true });
    case 'sup': return withSt({ sup: true, sub: false });
    case 'sub': return withSt({ sub: true, sup: false });
    case 'roman': return withSt({ i: false });
    case 'underline': return withSt({ u: true });
    case 'sc': return withSt({ sc: true });
    case 'break': out.push({ ch: ' ', ctx: st.ctx, el: node }); return;
    case 'inline-formula': out.push({ atom: true, lin: xFormulaLin(node, st), math: !!xDesc(node, 'mml:math').length || !!node.getElementsByTagNameNS(MMLNS, 'math').length, el: node, inline: true }); return;
    case 'disp-formula': {
      out.push({ blk: true });
      out.push({ atom: true, lin: xFormulaLin(node, st), math: !!node.getElementsByTagNameNS(MMLNS, 'math').length, el: node, disp: true, label: (xFirst(node, 'label') || {}).textContent || '' });
      const lab = xFirst(node, 'label'); if (lab) { out.push({ ch: ' ', ctx: st.ctx, el: lab }); xStream(lab, out, { ...st, ctx: { ...st.ctx, lab: true } }, opt); }
      out.push({ blk: true }); return;
    }
    case 'alternatives': { const mm = [...node.children].find(c => c.namespaceURI === MMLNS); if (mm) xStream(mm, out, st, opt); else if (node.children[0]) xStream(node.children[0], out, st, opt); return; }
    case 'title': out.push({ blk: true }); withSt({ ctx: { ...st.ctx, title: true, ignB: true } }); out.push({ blk: true }); return;
    // a list item's <label> (“(1)”) is compared with the label typed in Word; when Word numbers the list itself the label is not reported (procHunk)
    case 'label': if (node.parentNode && node.parentNode.localName === 'list-item') { withSt({ ctx: { ...st.ctx, lab: true, xlab: true } }); out.push({ ch: ' ', ctx: st.ctx, el: node, syn: true }); return; } withSt({ ctx: { ...st.ctx, lab: true } }); out.push({ ch: ' ', ctx: st.ctx, el: node, syn: true }); return;
    case 'p': case 'term': case 'def': case 'list-item': case 'disp-quote': case 'statement': case 'verse-line': case 'attrib': out.push({ blk: true }); kids(); out.push({ blk: true }); return;
    case 'list': {
      // list-type="simple" without <label>: the symbol (✓ ➢ ▪ …) is typed before the text, while Word draws it from the list numbering
      const simple = node.getAttribute('list-type') === 'simple';
      out.push({ blk: true });
      for (const li of xEls(node, 'list-item')) { out.push({ blk: true }); if (simple && !xFirst(li, 'label')) { const tmp = []; xStream(li, tmp, st, opt); xDropSym(tmp); for (const t of tmp) out.push(t); } else xStream(li, out, st, opt); }
      out.push({ blk: true }); return;
    }
    case 'tr': out.push({ blk: true }); kids(); out.push({ blk: true }); return;
    case 'th': out.push({ blk: true }); withSt({ ctx: { ...st.ctx, ignB: true } }); out.push({ blk: true }); return;
    case 'td': out.push({ blk: true }); kids(); out.push({ blk: true }); return;
    default: kids();
  }
}
// a table or figure without a label (position="anchor", e.g. a questionnaire in an appendix) belongs to the running text, as the Word table does
function xAnonFloat(node, out, st, opt) {
  out.push({ blk: true });
  const cap = xFirst(node, 'caption'); if (cap) xStream(cap, out, st, opt);
  if (node.localName === 'table-wrap') {
    const t = xDesc(node, 'table')[0]; if (t) xStream(t, out, st, opt);
    const fw = n => { for (let c = n.firstChild; c; c = c.nextSibling) { if (c.nodeType === 1 && /^(fn|fn-group)$/.test(c.localName)) { out.push({ blk: true }); fw(c); } else xStream(c, out, st, opt); } };
    const ft = xFirst(node, 'table-wrap-foot'); if (ft) fw(ft);
  }
  out.push({ blk: true });
}
// what a list item shows before its text: its <label>, else what list-type prints (order “1.”, alpha-lower “a.”, roman-upper “I.”, bullet “•”);
// list-type="simple" or none: '' (the label, if any, is typed in the text). null when the list-type is unknown
function xListLabel(li) {
  const lab = xFirst(li, 'label'); if (lab) return lab.textContent.replace(/\s+/g, '').trim();
  const l = li.parentNode; const lt = ((l && l.getAttribute('list-type')) || '').trim(); const n = xEls(l, 'list-item').indexOf(li) + 1;
  const F = { order: 'decimal', arabic: 'decimal', 'alpha-lower': 'lowerLetter', 'alpha-upper': 'upperLetter', 'roman-lower': 'lowerRoman', 'roman-upper': 'upperRoman' }[lt];
  if (F) return fmtNum(n, F) + '.';
  if (lt === 'bullet') return '•';
  if (lt === 'simple' || !lt) return '';
  return null;
}
// a list label that is a number or letter (“(1)”, “a.”, “iv)”), not a bullet symbol
const X_NUMLAB = /^[(\[]?(?:\d{1,3}|[A-Za-z]{1,2}|[ivxlIVXL]{1,6})[.)\]:]?$/;
// Wingdings / Symbol bullet glyphs as Unicode, for messages
const X_GLYPH = { '\uF0FC': '✓', '\uF0FB': '✗', '\uF0D8': '➢', '\uF0A7': '▪', '\uF076': '❖', '\uF0E0': '→', '\uF0E8': '➔', '\uF0F0': '⇨', '\uF06E': '■', '\uF071': '❑', '\uF0A8': '◻', '\uF0B7': '•', '\uF0D9': '◆', '\uF0C4': '►', o: 'o' };
const X_LSYM = /^(?:[\p{So}•▪◦‣⁃·○●■□◆◇►▸▹▻→⇒⇨➔➜➝➞➟➠➡➤✓✔✗✘–—*\-]|o)$/u;
const X_BR = { '(': ')', '[': ']', '{': '}' };
function xFoldBr(S) {
  for (let k = 1; k < S.length - 1; k++) {
    const a = S[k], p = S[k - 1], n = S[k + 1]; if (!a.atom || a.disp) continue;
    if (!p || !n || p.blk || n.blk || p.atom || n.atom || !X_BR[p.ch] || X_BR[p.ch] !== n.ch) continue;
    S[k] = { ...a, lin: [{ c: p.ch, it: null }, ...a.lin, { c: n.ch, it: null }] };
    S.splice(k + 1, 1); S.splice(k - 1, 1); k--;
  }
}
function xDropSym(S) {
  let k = 0; while (k < S.length && (S[k].blk || (!S[k].atom && X_WS.test(S[k].ch)))) k++;
  if (k >= S.length || S[k].atom || !X_LSYM.test(S[k].ch || '')) return;
  let j = k + 1; while (j < S.length && !S[j].blk && !S[j].atom && X_WS.test(S[j].ch)) j++;
  if (j === k + 1 && S[k].ch === 'o') return;
  S.splice(k, j - k);
}
function xFormulaLin(node, st) {
  const tmp = [];
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 1 && c.localName === 'label' && c.namespaceURI !== MMLNS) continue;
    if (c.nodeType === 1 && /^(graphic|inline-graphic)$/.test(c.localName)) { tmp.push({ atom: true, lin: [{ c: '[image]', it: null }] }); continue; }
    xStream(c, tmp, st, {});
  }
  return xCharsToLin(tmp);
}
const X_CTX0 = {};
const xInUrl = (P, pos) => { if (!P) return false; if (!P._urls) { P._urls = []; const re = /(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|\b10\.\d{4,9}\/\S+/g; let m; while ((m = re.exec(P.text)) !== null) P._urls.push([m.index, m.index + m[0].length]); } return P._urls.some(([a, b]) => pos >= a && pos < b); };
// history dates and how the article shows them; rev-request is “First Decision” (Both, 2026-12-30)
const X_DATES = [['received', 'Received'], ['rev-request', 'First Decision'], ['rev-recd', 'Revised'], ['accepted', 'Accepted']];
const X_DATE_LB = 'Received|First Decision|Revised|Accepted|Published';
const xSt0 = (ctx = X_CTX0) => ({ i: false, b: false, sup: false, sub: false, ctx });
const xSynth = (s, out, ctx, el, o = {}) => { for (const ch of s) out.push({ ch, i: !!o.i, b: !!o.b, sup: !!o.sup, sub: false, ctx, el, syn: true }); };

// one reference as the text MDPI shows (element-citation: names “Surname, G.; …”, parts in order; mixed-citation: as written); true for an element-citation
const X_REF_IT = /^(article-title|chapter-title|part-title|trans-title|data-title|italic)$/;
// skip: identifiers left out of the stream, e.g. {pmid, pmcid} when the other file does not show them
function xRefStream(r, out, skip) {
  const cit = xEls(r, /^(mixed-citation|element-citation|citation-alternatives|nlm-citation)$/)[0];
  if (!cit) return false;
  const c0 = cit.localName === 'citation-alternatives' ? (xEls(cit, /citation$/)[0] || cit) : cit;
  const mixed = c0.localName === 'mixed-citation';
  const walk = (n, st) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) { if (mixed) xStream(c, out, st); continue; }
      if (c.nodeType !== 1) continue;
      const ln = c.localName;
      if (ln === 'person-group') { xEls(c, /^(name|string-name|collab|etal)$/).forEach((nm, j) => { if (j) xSynth('; ', out, st.ctx, nm); if (nm.localName === 'etal') { xSynth('et al.', out, st.ctx, nm); return; } if (nm.localName === 'collab') { xStream(nm, out, st); return; } const s = xFirst(nm, 'surname'), g = xFirst(nm, 'given-names'), sf = xFirst(nm, 'suffix'); if (s) xStream(s, out, st); if (g) { xSynth(', ', out, st.ctx, nm); xStream(g, out, st); } if (sf) { xSynth(', ', out, st.ctx, nm); xStream(sf, out, st); } }); if (!mixed) xSynth(' ', out, st.ctx, c); continue; }
      if (ln === 'label' || ln === 'object-id' || (ln === 'pub-id' && (/^doi$/i.test(c.getAttribute('pub-id-type') || '') || (skip && skip.has((c.getAttribute('pub-id-type') || '').toLowerCase()))))) continue;
      const ctx = { ...st.ctx, refIt: X_REF_IT.test(ln) || st.ctx.refIt, free: st.ctx.free || (!mixed && /^(comment|std|date-in-citation|uri|ext-link|isbn|issn|annotation|series|access-date)$/.test(ln)) };
      // MDPI shows <pub-id pub-id-type="arxiv">2303.11366</pub-id> as “arXiv:2303.11366”
      if (!mixed && ln === 'pub-id' && /^arxiv$/i.test(c.getAttribute('pub-id-type') || '') && !/^\s*arxiv/i.test(c.textContent)) xSynth('arXiv:', out, ctx, c);
      // …and <pub-id pub-id-type="pmid">35182472</pub-id> as “PMID: 35182472” (likewise PMCID)
      if (!mixed && ln === 'pub-id' && /^(pmid|pmcid)$/i.test(c.getAttribute('pub-id-type') || '') && !/^\s*pmc?id\s*:/i.test(c.textContent)) xSynth(c.getAttribute('pub-id-type').toUpperCase() + ': ', out, ctx, c);
      // …and <isbn>978-3-030-10686-7</isbn> as “ISBN 978-3-030-10686-7” (likewise ISSN)
      if (!mixed && (ln === 'isbn' || ln === 'issn') && !/^\s*is[bs]n/i.test(c.textContent)) xSynth(ln.toUpperCase() + ' ', out, ctx, c);
      // …and <volume>1</volume> in a book (<element-citation publication-type="book">) as “Volume 1”
      if (!mixed && ln === 'volume' && /^book$/i.test(c0.getAttribute('publication-type') || '') && !/^\s*vol/i.test(c.textContent)) xSynth('Volume ', out, ctx, c);
      xStream(c, out, { ...st, ctx });
      if (!mixed) xSynth(' ', out, ctx, c);
    }
  };
  walk(c0, xSt0({ ref: true }));
  return !mixed;
}

// a PMID or PMCID the XML adds to a reference is normal tagging work, as a DOI is: compared only when Word or the PDF shows one (Both, 2026-12-30)
const xIdSkip = text => new Set([['pmid', /\bPMID\b/i], ['pmcid', /\bPMC(?:ID\b|\s?\d)/i]].filter(([, re]) => !re.test(text)).map(([k]) => k));
// a group or organisation written as a person (<name><surname>STROBE Initiative</surname></name>, no <given-names>) belongs in <collab>
const X_ORG = /\b(Initiative|Group|Organi[sz]ation|Association|Society|Committee|Council|Agency|Institute|Institution|Department|Ministry|Office|Foundation|Consortium|Network|Cent(?:er|re)|Collaborat(?:ion|ive|ors)|Board|Commission|Panel|Team|Task Force|Working Party|Union|University|Bureau|Service|Company|Corporation|Federation|Alliance|Program(?:me)?|Project|Authority|Administration|Registry|Trust|Investigators|Inc|Ltd|LLC|GmbH|Co)\b\.?/;
// every <name> with a <surname> but no <given-names>, in the author and editor list and in the references:
// right for a person known by one name (XML guideline 4.2.3), wrong for a group (org: an organisation word, or an acronym of two letters or more such as WHO, STROBE)
function xSurnameOnly(X) {
  const out = [];
  for (const nm of X.getElementsByTagName('name')) {
    const sn = xFirst(nm, 'surname'), gn = xFirst(nm, 'given-names');
    if (!sn || (gn && gn.textContent.trim())) continue;
    const text = sn.textContent.replace(/\s+/g, ' ').trim(); if (!text) continue;
    const ref = nm.closest && nm.closest('ref'); const ct = nm.closest && nm.closest('contrib');
    const where = ref ? 'ref' : ct && ct.getAttribute('contrib-type') === 'editor' ? 'editor' : ct ? 'author' : 'other';
    out.push({ el: nm, text, where, org: X_ORG.test(text) || /(?:^|\s)[A-Z][A-Z0-9&-]+(?=\s|$)/.test(text) });
  }
  return out;
}
