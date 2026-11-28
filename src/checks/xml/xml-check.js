/* ---- XML check: one JATS XML file on its own, against the MDPI XML guideline (sections 4 Front, 5 Body, 6 Back) ----
   Everything runs in the browser; the file is never uploaded. Uses xParse/xEls/xFirst/xDesc/xSurnameOnly from compare/xml/jats.js. */
const XC_CREDIT = {
  'Conceptualization': 'conceptualization', 'Data curation': 'data-curation', 'Formal analysis': 'formal-analysis', 'Funding acquisition': 'funding-acquisition',
  'Investigation': 'investigation', 'Methodology': 'methodology', 'Project administration': 'project-administration', 'Resources': 'resources', 'Software': 'software',
  'Supervision': 'supervision', 'Validation': 'validation', 'Visualization': 'visualization', 'Writing – original draft': 'writing-original-draft', 'Writing – review & editing': 'writing-review-editing'
};
// <subject> ↔ article-type (MDPI Article Types; pairs seen in the team's XML files, 2026-11)
const XC_ATYPE = { 'Article': 'research-article', 'Review': 'review-article', 'Systematic Review': 'review-article', 'Editorial': 'editorial', 'Case Report': 'case-report', 'Interesting Images': 'research-article',
  'Communication': 'brief-report', 'Brief Report': 'brief-report', 'Letter': 'letter', 'Comment': 'commentary', 'Reply': 'reply', 'Correction': 'correction', 'Retraction': 'retraction', 'Book Review': 'book-review', 'Perspective': 'article-commentary', 'Opinion': 'article-commentary', 'Technical Note': 'brief-report', 'Data Descriptor': 'data-paper', 'Protocol': 'research-article', 'Meeting Report': 'meeting-report', 'Expression of Concern': 'expression-of-concern' };
const XC_PUBTYPE = new Set(['journal', 'book', 'confproc', 'thesis', 'patent', 'web', 'other', 'standard', 'commun', 'gov']);
const XC_LISTTYPE = new Set(['simple', 'bullet', 'order', 'alpha-lower', 'alpha-upper', 'roman-lower', 'roman-upper']);
const XC_ABS = { 'plain-language-summary': 'Simple Summary', 'summary': 'Featured Application', 'key-points': 'Highlights' };
// order of the <back> parts (XML guideline 6, as the team's files have it: figures and tables, then the Publisher's Note)
const XC_BACK_ORDER = ['supplementary materials', 'author contributions', 'institutional review board statement', 'informed consent statement', 'data availability statement', 'acknowledgments', 'conflicts of interest', 'sample availability', 'list of contributions', 'glossary', 'appendix', 'references', 'figures and tables', 'publisher’s note'];

function checkXml(xmlText, opts = {}) {
  const text = typeof xmlText === 'string' ? xmlText : new TextDecoder().decode(xmlText);
  const { doc: X, lineOf } = xParse(text, 'en');
  const art = X.documentElement;
  if (!art || art.localName !== 'article') throw new Error('This XML is not JATS (no <article> element)');
  const F = [];
  const lineAt = el => { for (let e = el; e && e.nodeType === 1; e = e.parentNode) { const l = lineOf.get(e); if (l) return l; } return null; };
  const txt = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  const clip = s => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > 140 ? s.slice(0, 137) + '…' : s; };
  const add = (sev, part, cat, el, msg, rule, excerpt) => F.push({ sev, part, cat, line: lineAt(el), msg, rule: rule || '', excerpt: excerpt == null ? clip(txt(el)) : clip(excerpt) });
  const E = (part, cat, el, msg, rule, ex) => add('error', part, cat, el, msg, rule, ex);
  const C = (part, cat, el, msg, rule, ex) => add('check', part, cat, el, msg, rule, ex);
  const XL = 'http://www.w3.org/1999/xlink';
  const href = e => (e.getAttributeNS(XL, 'href') || e.getAttribute('xlink:href') || '').trim();
  const all = [...X.getElementsByTagName('*')];
  const front = xFirst(art, 'front'), body = xFirst(art, 'body'), back = xFirst(art, 'back');
  const jm = xFirst(front, 'journal-meta'), meta = xFirst(front, 'article-meta');
  const partOf = el => { for (let e = el; e && e.nodeType === 1; e = e.parentNode) { if (e.localName === 'ref-list') return 'ref'; if (e.localName === 'front') return 'front'; if (e.localName === 'body') return 'body'; if (e.localName === 'back') return 'back'; } return 'front'; };
  const pid = meta ? txt(xEls(meta, 'article-id').find(a => a.getAttribute('pub-id-type') === 'publisher-id')) : '';
  const jid = jm ? txt(xEls(jm, 'journal-id').find(a => a.getAttribute('journal-id-type') === 'publisher-id') || xFirst(jm, 'journal-id')) : '';
  const sfx = pid ? '-' + pid : '';

  /* --- whole file --- */
  const byId = new Map(); const dup = new Set();
  all.forEach(e => { const id = e.getAttribute('id'); if (!id) return; if (byId.has(id)) dup.add(id); else byId.set(id, e); });
  dup.forEach(id => E(partOf(byId.get(id)), 'ids', byId.get(id), `The id “${id}” is used more than once; every id must be unique`, '4–6: the id of each element is unique'));
  // ids built from another manuscript (copied from an old XML): every “-xxxx-1234567” suffix must be this paper's publisher-id
  if (pid) { const other = new Map(); all.forEach(e => { const id = e.getAttribute('id') || ''; const m = id.match(/-([a-z]+-\d{5,})$/) || id.match(/^([a-z]+-\d{5,})-/); if (m && m[1] !== pid && !other.has(m[1])) other.set(m[1], e); });
    other.forEach((e, o) => E(partOf(e), 'ids', e, `The id “${e.getAttribute('id')}” has the manuscript ID “${o}”, but this paper is “${pid}”`, 'ids end with the manuscript ID', e.getAttribute('id'))); }
  // characters: private-use or replacement characters show as boxes; other characters must be written as &#x…; (guideline 5.1 Symbols)
  { const bad = text.match(/[\uE000-\uF8FF\uFFFD]/g); if (bad) E('body', 'chars', art, `The file has ${bad.length} character(s) that show as boxes (${[...new Set(bad)].map(c => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(', ')}) → replace with the real Unicode character`, '5.1 Symbols: UTF-8 Unicode', '');
    const raw = []; const re = /[^\x00-\x7F]/gu; let m; const lines = text.split('\n'); lines.forEach((l, i) => { if (raw.length < 20) while ((m = re.exec(l)) !== null && raw.length < 20) raw.push({ ch: m[0], line: i + 1 }); re.lastIndex = 0; });
    raw.forEach(r => F.push({ sev: 'check', part: 'body', cat: 'chars', line: r.line, msg: `“${r.ch}” is typed as a raw character; the guideline writes symbols as &#x${r.ch.codePointAt(0).toString(16).toUpperCase()};`, rule: '5.1 Symbols: “&#xCharacter code;”', excerpt: lines[r.line - 1].trim().slice(0, 140) })); }
  // every <xref> must reach an element of its own type
  const RT = { bibr: ['ref'], fig: ['fig'], table: ['table-wrap'], 'disp-formula': ['disp-formula'], aff: ['aff'], fn: ['fn'], 'table-fn': ['fn'], app: ['app', 'supplementary-material'], sec: ['sec'], corresp: ['corresp'], 'supplementary-material': ['supplementary-material', 'app'], scheme: ['fig'], 'boxed-text': ['boxed-text'], statement: ['statement'], list: ['list'] };
  xDesc(art, 'xref').forEach(x => {
    const rt = x.getAttribute('ref-type') || '', rids = (x.getAttribute('rid') || '').split(/\s+/).filter(Boolean);
    if (!rids.length) { E(partOf(x), 'links', x, `<xref> “${txt(x)}” has no rid`, 'rid matches the id of the related part'); return; }
    rids.forEach(rid => { const t = byId.get(rid); if (!t) { E(partOf(x), 'links', x, `<xref rid="${rid}"> points to an id that is not in the file`, 'rid matches the id of the related part'); return; }
      if (RT[rt] && !RT[rt].includes(t.localName)) E(partOf(x), 'links', x, `<xref ref-type="${rt}"> points to a <${t.localName}>; the ref-type should match the target`, 'ref-type: bibr/fig/table/sec/app/aff/corresp/fn'); });
    // the cited number must be the target's label: [<xref rid="B5">6</xref>], <xref rid="…-f002">Figure 3</xref>
    const t = byId.get(rids[0]); if (!t || rids.length > 1) return;
    const lab = txt(xFirst(t, 'label')); const xt = txt(x);
    if (rt === 'bibr') { const a = xt.match(/^\d+$/), b = lab.match(/^(\d+)\.?$/); if (a && b && a[0] !== b[1]) E(partOf(x), 'links', x, `Citation “${xt}” links to reference ${b[1]}`, 'the text of the citation is the reference number'); }
    if (/^(fig|table|scheme)$/.test(rt) && lab) { const a = xt.match(/(?:Figure|Table|Scheme|Chart|Graph)s?\s+([A-Z]?\d+)/), b = lab.match(/([A-Z]?\d+)/); if (a && b && a[1] !== b[1]) E(partOf(x), 'links', x, `“${xt}” links to ${lab}`, 'the RID value matches the related figure/table'); }
  });
  // citation ranges must be expanded: [3–5] → 3,4,5 each with its own <xref>; Figures 1–3 → Figure 1, Figure 2 and Figure 3 (guideline 5.1, 5.2)
  xDesc(art, 'xref').forEach(x => { const rt = x.getAttribute('ref-type'); if (!/^(bibr|fig|table|sec)$/.test(rt)) return; const n = x.nextSibling; if (!n || n.nodeType !== 3) return;
    const v = n.nodeValue; if (rt === 'bibr' ? /^\s*[–\-—]\s*$/.test(v) && n.nextSibling && n.nextSibling.localName === 'xref' : /^[a-z]?\s*[–\-—]\s*\d/.test(v)) E(partOf(x), 'links', x, rt === 'bibr' ? `Citation range “${txt(x)}${v.trim()}${txt(n.nextSibling)}” is not expanded → write every number with its own <xref>` : `“${txt(x)}${v.slice(0, 6).trim()}” is a range with only the first item linked → link every item (“Figure 1, Figure 2 and Figure 3”)`, '5.1/5.2 citation tables: [3–5] and Figures 1–3 are expanded', txt(x.parentNode)); });

  /* --- 4.1 journal and 4.2 article information --- */
  if (!jm) E('front', 'meta', front || art, 'No <journal-meta>', '4.1');
  else {
    if (!jid) E('front', 'meta', jm, 'No <journal-id journal-id-type="publisher-id">', '4.1');
    const jtg = xFirst(jm, 'journal-title-group');
    if (!jtg || !xFirst(jtg, 'journal-title')) E('front', 'meta', jm, 'No <journal-title>', '4.1');
    else { const ab = xEls(jtg, 'abbrev-journal-title'); ['publisher', 'pubmed'].forEach(t => { if (!ab.some(a => a.getAttribute('abbrev-type') === t)) E('front', 'meta', jtg, `No <abbrev-journal-title abbrev-type="${t}">`, '4.1'); }); }
    const issn = xEls(jm, 'issn'); if (!issn.some(i => i.getAttribute('pub-type') === 'epub')) E('front', 'meta', jm, 'No <issn pub-type="epub">', '4.1'); issn.forEach(i => { if (!/^\d{4}-\d{3}[\dX]$/.test(txt(i))) E('front', 'meta', i, `ISSN “${txt(i)}” is not in the form 1234-567X`, '4.1'); });
    const pn = xFirst(xFirst(jm, 'publisher'), 'publisher-name'); if (!pn || txt(pn) !== 'MDPI') E('front', 'meta', pn || jm, '<publisher-name> must be “MDPI”', '4.1');
  }
  if (!meta) { E('front', 'meta', front || art, 'No <article-meta>', '4.2'); }
  else {
    const doi = xEls(meta, 'article-id').find(a => a.getAttribute('pub-id-type') === 'doi');
    if (!doi) E('front', 'meta', meta, 'No <article-id pub-id-type="doi">', '4.2'); else if (!/^10\.3390\/[a-z]+\d+$/i.test(txt(doi))) C('front', 'meta', doi, `Article DOI “${txt(doi)}” is not in the form 10.3390/journalNNNNNNN`, '4.2');
    if (!pid) E('front', 'meta', meta, 'No <article-id pub-id-type="publisher-id"> (manuscript ID)', '4.2'); else if (jid && !pid.startsWith(jid + '-')) C('front', 'meta', meta, `Manuscript ID “${pid}” does not start with the journal ID “${jid}”`, '4.2');
    // 4.2.1 article type
    const subj = xDesc(xFirst(meta, 'article-categories'), 'subject')[0]; const at = art.getAttribute('article-type') || '';
    if (!subj) E('front', 'meta', meta, 'No <article-categories><subj-group><subject>', '4.2.1');
    else { const want = XC_ATYPE[txt(subj)]; if (want && at && want !== at) E('front', 'meta', subj, `<subject>${txt(subj)}</subject> goes with article-type="${want}", but <article> has article-type="${at}"`, '4.2.1: subject and article-type correspond'); else if (!want) C('front', 'meta', subj, `Article type “${txt(subj)}”: check that article-type="${at}" is the right pair`, '4.2.1'); }
    // editorials, corrections and the like have no abstract or keywords
    const noAbs = /^(editorial|correction|retraction|expression-of-concern|book-review|obituary|announcement|addendum|news)$/.test(at);
    // 4.2.2 title
    const ttl = xFirst(xFirst(meta, 'title-group'), 'article-title'); if (!ttl || !txt(ttl)) E('front', 'meta', meta, 'No <title-group><article-title>', '4.2.2');
    // 4.2.3 authors, 4.2.4 editors
    const contribs = xDesc(meta, 'contrib');
    if (!contribs.some(c => c.getAttribute('contrib-type') === 'author')) E('front', 'authors', meta, 'No <contrib contrib-type="author">', '4.2.3');
    contribs.forEach(c => {
      const ty = c.getAttribute('contrib-type'); const nm = xFirst(c, 'name'), col = xFirst(c, 'collab');
      const who = nm ? [txt(xFirst(nm, 'given-names')), txt(xFirst(nm, 'surname'))].filter(Boolean).join(' ') : txt(col) || '(no name)';
      if (!/^(author|editor)$/.test(ty || '')) E('front', 'authors', c, `<contrib> for “${who}” has contrib-type="${ty || ''}"; use "author" (or "editor" for an academic editor)`, '4.2.3');
      if (!nm && !col) E('front', 'authors', c, 'This <contrib> has neither <name> nor <collab>', '4.2.3');
      if (nm) { if (!xFirst(nm, 'surname')) E('front', 'authors', nm, `“${who}”: <name> has no <surname>`, '4.2.3: surname in <surname>, given names in <given-names>'); xEls(nm).forEach(k => { if (!/^(surname|given-names|prefix|suffix)$/.test(k.localName)) E('front', 'authors', k, `<${k.localName}> is not allowed inside <name>`, '4.2.3'); }); }
      const kids = [...c.children]; const iName = kids.findIndex(k => k.localName === 'name' || k.localName === 'collab');
      if (ty === 'editor') { const r = xEls(c, 'role'); if (!r.length || txt(r[0]) !== 'Academic Editor') E('front', 'authors', c, `Editor “${who}”: add <role>Academic Editor</role> under </name>`, '4.2.4'); return; }
      // ORCID
      xEls(c, 'contrib-id').forEach(o => { const v = txt(o);
        if (o.getAttribute('contrib-id-type') !== 'orcid' || o.getAttribute('authenticated') !== 'true') E('front', 'authors', o, `${who}: ORCID needs contrib-id-type="orcid" authenticated="true"`, '4.2.3 ORCID');
        if (!/^https:\/\/orcid\.org\/\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(v)) E('front', 'authors', o, `${who}: ORCID “${v}” should be https://orcid.org/0000-0000-0000-0000`, '4.2.3 ORCID');
        if (iName >= 0 && kids.indexOf(o) > iName) E('front', 'authors', o, `${who}: put <contrib-id> (ORCID) above <name>`, '4.2.3 ORCID'); });
      // CRediT roles
      xEls(c, 'role').forEach(r => { const term = r.getAttribute('vocab-term') || '', v = txt(r);
        if (r.getAttribute('vocab') !== 'credit' || r.getAttribute('vocab-identifier') !== 'https://credit.niso.org/') E('front', 'authors', r, `${who}: <role> needs vocab="credit" vocab-identifier="https://credit.niso.org/"`, '4.2.3 CRediT');
        const slug = XC_CREDIT[term]; if (!slug) { E('front', 'authors', r, `${who}: vocab-term “${term}” is not one of the 14 CRediT roles`, '4.2.3 CRediT table'); return; }
        const uri = `https://credit.niso.org/contributor-roles/${slug}/`; if (r.getAttribute('vocab-term-identifier') !== uri) E('front', 'authors', r, `${who}: vocab-term-identifier for “${term}” should be ${uri}`, '4.2.3 CRediT table');
        if (v !== term) E('front', 'authors', r, `${who}: the <role> text “${v}” should be the same as vocab-term “${term}”`, '4.2.3 CRediT');
        if (iName >= 0 && kids.indexOf(r) < iName) E('front', 'authors', r, `${who}: put <role> under </name>`, '4.2.3 CRediT'); });
      xEls(c, 'xref').forEach(x => { if (iName >= 0 && kids.indexOf(x) < iName) E('front', 'authors', x, `${who}: put the affiliation/correspondence <xref> under </name>`, '4.2.3'); });
    });
    const authorN = contribs.filter(c => c.getAttribute('contrib-type') === 'author').length;
    const roleN = contribs.filter(c => c.getAttribute('contrib-type') === 'author' && xFirst(c, 'role')).length;
    if (authorN && roleN && roleN < authorN) contribs.filter(c => c.getAttribute('contrib-type') === 'author' && !xFirst(c, 'role')).forEach(c => { const nm = xFirst(c, 'name');
      C('front', 'authors', c, `${nm ? [txt(xFirst(nm, 'given-names')), txt(xFirst(nm, 'surname'))].filter(Boolean).join(' ') : txt(xFirst(c, 'collab'))} has no CRediT <role>, but other authors do; check the Author Contributions`, '4.2.3 CRediT: the roles of each author', ''); });
    // 4.2.5 affiliations
    xDesc(meta, 'aff').forEach(a => { const id = a.getAttribute('id') || '', lab = txt(xFirst(a, 'label')); const m = id.match(/^af(\d+)/);
      if (!id) E('front', 'authors', a, 'This <aff> has no id', '4.2.5');
      if (m && lab && lab !== m[1]) E('front', 'authors', a, `<aff id="${id}"> has <label>${lab}</label>; the number should match the id`, '4.2.5');
      [...a.childNodes].forEach(n => { if (n.nodeType === 3 && /\S+@\S+\.\w/.test(n.nodeValue)) E('front', 'authors', a, `An e-mail address in the affiliation is not tagged with <email>: “${(n.nodeValue.match(/\S+@\S+\.\w+/) || [''])[0]}”`, '4.2.5'); }); });
    // 4.2.6 correspondence, 4.2.7 front notes
    const an = xFirst(meta, 'author-notes');
    if (an) {
      xEls(an, 'corresp').forEach(c => { if (!c.getAttribute('id')) E('front', 'authors', c, '<corresp> has no id', '4.2.6'); if (!xFirst(c, 'label')) E('front', 'authors', c, '<corresp> has no <label>', '4.2.6'); [...c.childNodes].forEach(n => { if (n.nodeType === 3 && /\S+@\S+\.\w/.test(n.nodeValue)) E('front', 'authors', c, 'An e-mail address in the correspondence is not tagged with <email>', '4.2.6'); }); });
      xEls(an, 'fn').forEach(f => { if (!f.getAttribute('id')) E('front', 'authors', f, 'This front note <fn> has no id', '4.2.7'); if (!xFirst(f, 'label')) E('front', 'authors', f, 'This front note has no <label> with its symbol', '4.2.7'); if (!xFirst(f, 'p')) E('front', 'authors', f, 'The front note text should be in <p>', '4.2.7'); });
    }
    // 4.2.8 / 4.2.10 dates
    const dCheck = (d, what, needDay) => { const day = xFirst(d, 'day'), mo = xFirst(d, 'month'), yr = xFirst(d, 'year');
      if (needDay && !day) E('front', 'dates', d, `${what}: no <day>`, '4.2.8'); if (!mo) E('front', 'dates', d, `${what}: no <month>`, '4.2.8'); if (!yr) E('front', 'dates', d, `${what}: no <year>`, '4.2.8');
      if (day && !/^\d{2}$/.test(txt(day))) E('front', 'dates', day, `${what}: <day>${txt(day)}</day> must be two digits`, '4.2.8: two-digit day and month, four-digit year');
      if (mo && !/^\d{2}$/.test(txt(mo))) E('front', 'dates', mo, `${what}: <month>${txt(mo)}</month> must be two digits`, '4.2.8');
      if (yr && !/^\d{4}$/.test(txt(yr))) E('front', 'dates', yr, `${what}: <year>${txt(yr)}</year> must be four digits`, '4.2.8');
      [day, mo, yr].forEach(e => { if (e && /^0+$/.test(txt(e))) E('front', 'dates', e, `${what}: <${e.localName}> cannot be all zeros`, '4.2.8'); });
      if (mo && (Number(txt(mo)) < 1 || Number(txt(mo)) > 12)) E('front', 'dates', mo, `${what}: month ${txt(mo)} does not exist`, '4.2.8');
      if (day && (Number(txt(day)) < 1 || Number(txt(day)) > 31)) E('front', 'dates', day, `${what}: day ${txt(day)} does not exist`, '4.2.8');
      return yr && mo ? new Date(Date.UTC(Number(txt(yr)), Number(txt(mo)) - 1, day ? Number(txt(day)) : 1)) : null; };
    const pds = xEls(meta, 'pub-date'); const ep = pds.find(p => p.getAttribute('pub-type') === 'epub');
    let pubD = null; if (!ep) E('front', 'dates', meta, 'No <pub-date pub-type="epub"> (published date)', '4.2.8'); else pubD = dCheck(ep, 'Published date', true);
    const col = pds.find(p => p.getAttribute('pub-type') === 'collection'); if (col) dCheck(col, 'Collection month', false);
    pds.filter(p => p.getAttribute('date-type') === 'update').forEach(u => { dCheck(u, 'Update date', true); if (u.getAttribute('publication-format') !== 'electronic') E('front', 'dates', u, 'Update date needs publication-format="electronic"', '4.2.8'); if (ep && pds.indexOf(u) > pds.indexOf(ep)) E('front', 'dates', u, 'Put the update date before <pub-date pub-type="epub">', '4.2.8'); });
    if (!xFirst(meta, 'volume')) C('front', 'dates', meta, 'No <volume>', '4.2.8'); if (!xFirst(meta, 'elocation-id') && !xFirst(meta, 'fpage')) E('front', 'dates', meta, 'No <elocation-id> (or <fpage>/<lpage>)', '4.2.8');
    const hist = xFirst(meta, 'history'); const hd = {};
    if (!hist) E('front', 'dates', meta, 'No <history> (received/accepted dates)', '4.2.10');
    else { xEls(hist, 'date').forEach(d => { const t = d.getAttribute('date-type'); const nm = { received: 'Received', 'rev-recd': 'Revised', accepted: 'Accepted' }[t]; if (!nm) { E('front', 'dates', d, `<date date-type="${t}"> is not received, rev-recd or accepted`, '4.2.10'); return; } const v = dCheck(d, nm + ' date', true); if (!hd[t]) hd[t] = { v, d }; });
      ['received', 'accepted'].forEach(t => { if (!hd[t]) E('front', 'dates', hist, `No <date date-type="${t}">`, '4.2.10'); });
      const seq = [['received', hd.received], ['rev-recd', hd['rev-recd']], ['accepted', hd.accepted], ['published', pubD ? { v: pubD, d: ep } : null]].filter(x => x[1] && x[1].v);
      for (let k = 1; k < seq.length; k++) if (seq[k][1].v < seq[k - 1][1].v) E('front', 'dates', seq[k][1].d, `The ${seq[k][0]} date is before the ${seq[k - 1][0]} date`, '4.2.10'); }
    // 4.2.11 copyright
    const perm = xFirst(meta, 'permissions');
    if (!perm) E('front', 'meta', meta, 'No <permissions> (copyright)', '4.2.11');
    else { const cy = xFirst(perm, 'copyright-year'), cs = xFirst(perm, 'copyright-statement'); const py = ep ? txt(xFirst(ep, 'year')) : '';
      if (!cs) E('front', 'meta', perm, 'No <copyright-statement>', '4.2.11'); else if (py && !txt(cs).includes(py)) E('front', 'meta', cs, `Copyright statement “${txt(cs)}” does not have the publication year ${py}`, '4.2.11');
      if (!cy) E('front', 'meta', perm, 'No <copyright-year>', '4.2.11'); else if (py && txt(cy) !== py) E('front', 'meta', cy, `<copyright-year>${txt(cy)}</copyright-year> should be the publication year ${py}`, '4.2.11: the copyright year is the publication year');
      const lic = xFirst(perm, 'license'); const el = lic ? xDesc(lic, 'ext-link')[0] : null; if (!lic) E('front', 'meta', perm, 'No <license>', '4.2.11'); else if (!el) E('front', 'meta', lic, 'The license link should be in <ext-link>', '4.2.11'); else if (!/creativecommons\.org\/licenses\//.test(href(el))) C('front', 'meta', el, `License link “${href(el)}”: check it`, '4.2.11'); }
    const prev = hist ? hist.previousElementSibling : null; if (hist && perm && hist.nextElementSibling !== perm) C('front', 'meta', perm, '<permissions> should come right after </history>', '4.2.11 position');
    // 4.2.13 abstracts
    const abs = xEls(meta, 'abstract');
    if (!abs.some(a => !a.getAttribute('abstract-type')) && !noAbs) E('front', 'abstract', meta, 'No <abstract>', '4.2.13');
    abs.forEach(a => { const ty = a.getAttribute('abstract-type'), t = xFirst(a, 'title');
      if (ty) { const want = XC_ABS[ty]; if (!want) C('front', 'abstract', a, `abstract-type="${ty}": check it (Simple Summary = plain-language-summary, Featured Application = summary, Highlights = key-points)`, '4.2.13'); else if (!t || txt(t) !== want) E('front', 'abstract', t || a, `<abstract abstract-type="${ty}"> needs <title>${want}</title>`, '4.2.13'); }
      else if (abs.length > 1 && (!t || txt(t) !== 'Abstract')) E('front', 'abstract', a, 'With a Simple Summary, Featured Application or Highlights, the abstract needs <title>Abstract</title>', '4.2.13');
      const p0 = xFirst(a, 'p'); if (p0 && /^\s*Abstract\s*:/i.test(p0.textContent)) E('front', 'abstract', p0, 'The word “Abstract:” should not be inside <p>', '4.2.13');
      if (!xFirst(a, 'p') && !xFirst(a, 'sec')) E('front', 'abstract', a, 'The abstract text should be in <p>', '4.2.13'); });
    // 4.2.14 keywords
    const kgs = xEls(meta, 'kwd-group'); if (!kgs.length && !noAbs) C('front', 'abstract', meta, 'No <kwd-group> (keywords)', '4.2.14');
    kgs.forEach(g => { const ty = g.getAttribute('kwd-group-type'); const ks = xEls(g, 'kwd');
      if (!ks.length) E('front', 'abstract', g, '<kwd-group> has no <kwd>', '4.2.14');
      ks.forEach(k => { if (!txt(k)) E('front', 'abstract', k, 'Empty <kwd>', '4.2.14'); else if (/;/.test(txt(k))) E('front', 'abstract', k, `Keyword “${txt(k)}” has a semicolon: each keyword goes in its own <kwd>`, '4.2.14'); else if (/[.;,]\s*$/.test(txt(k))) C('front', 'abstract', k, `Keyword “${txt(k)}” ends with punctuation`, '4.2.14'); });
      if (ty && !/^(author|author-generated)$/i.test(ty)) { const t = xFirst(g, 'title'); if (!t || txt(t) !== ty) E('front', 'abstract', g, `<kwd-group kwd-group-type="${ty}"> needs <title>${ty}</title>`, '4.2.14: the title is the same as kwd-group-type'); } });
    // 4.2.15 funding
    const fg = xFirst(meta, 'funding-group');
    if (!fg) (noAbs ? C : E)('front', 'funding', meta, 'No <funding-group> (use <funding-statement>This research received no external funding.</funding-statement> when there is none)', '4.2.15 Situation 1');
    else {
      const kgL = kgs[kgs.length - 1]; if (kgL && [...meta.children].indexOf(fg) < [...meta.children].indexOf(kgL)) E('front', 'funding', fg, '<funding-group> should come after </kwd-group>', '4.2.15 position');
      const fs = xFirst(fg, 'funding-statement'); if (!fs) E('front', 'funding', fg, 'No <funding-statement>', '4.2.15');
      const stT = fs ? txt(fs).toLowerCase().replace(/\s+/g, ' ') : '';
      xEls(fg, 'award-group').forEach(g => {
        const srcs = xEls(g, 'funding-source'), ids = xEls(g, 'award-id');
        if (!srcs.length && !ids.length) E('front', 'funding', g, 'This <award-group> has neither <funding-source> nor <award-id>', '4.2.15');
        ids.forEach(i => { const v = txt(i);
          const parts = v.split(/\s(?:and|&)\s|[;,]\s*/).map(x => x.trim()).filter(x => /\d/.test(x));
          if (parts.length > 1 && parts.every(x => x.length <= 40 && !/\s\S+\s\S+\s/.test(x))) E('front', 'funding', i, `<award-id>${v}</award-id> holds more than one grant number → one <award-id> for each`, '4.2.15 Situation 3: each grant number in its own <award-id>');
          else if (v.length > 60) C('front', 'funding', i, `<award-id> holds a long text (${v.length} characters); it should hold only the grant number`, '4.2.15: <award-id> is the grant number');
          const op = (v.match(/\(/g) || []).length, cl = (v.match(/\)/g) || []).length; if (op !== cl) E('front', 'funding', i, `<award-id>${v}</award-id> has an unmatched bracket`, '4.2.15');
          if (stT && !stT.includes(v.toLowerCase())) C('front', 'funding', i, `Grant number “${v}” is not in the funding statement`, '4.2.15'); });
        srcs.forEach(s => { const iw = xFirst(s, 'institution-wrap'); if (iw) { const iid = xFirst(iw, 'institution-id'); if (!xFirst(iw, 'institution')) E('front', 'funding', iw, '<institution-wrap> has no <institution>', '4.2.15 ROR'); if (iid && (iid.getAttribute('institution-id-type') !== 'ROR' || !/^https:\/\/ror\.org\/0[a-z0-9]{8}$/.test(txt(iid)))) E('front', 'funding', iid, `ROR id “${txt(iid)}” should be institution-id-type="ROR" and https://ror.org/0xxxxxxxx`, '4.2.15 ROR'); } });
      });
      if (stT && /received no external funding/.test(stT) && xFirst(fg, 'award-group')) E('front', 'funding', fg, 'The statement says there is no funding, but there is an <award-group>', '4.2.15 Situation 1');
    }
    // 4.2.16 key contribution
    xEls(front, 'notes').forEach(n => { const t = xFirst(n, 'title'); if (n.getAttribute('notes-type') && t && n.getAttribute('notes-type') !== txt(t)) E('front', 'meta', n, `notes-type="${n.getAttribute('notes-type')}" should be the same as the title “${txt(t)}”`, '4.2.16'); });
  }

  /* --- names with only a surname: their own check (Both, 2026-11-28) --- */
  xSurnameOnly(X).forEach(n => { const W = n.where === 'ref' ? 'Reference' : n.where === 'editor' ? 'Academic editor' : 'Author';
    if (n.org) E(n.where === 'ref' ? 'ref' : 'front', 'surname', n.el, `${W}: “${n.text}” is a group or organisation in <name><surname> → use <collab>${n.text}</collab>`, '4.2.3 / 6.6 tips e: an organisation goes in <collab>', n.text);
    else C(n.where === 'ref' ? 'ref' : 'front', 'surname', n.el, `${W}: “${n.text}” has only a <surname>, no <given-names>. Right for a person known by one name; a company, group or organisation goes in <collab>`, '4.2.3: a one-word name is tagged <surname> only', n.text); });

  /* --- 5 body --- */
  if (!body) E('body', 'sections', art, 'No <body>', '5');
  else {
    const secType = t => { t = t.replace(/^\s*\d+(\.\d+)*\.?\s*/, '').trim();
      if (/^Introduction$/i.test(t)) return 'intro'; if (/^(Methods|Methodology|Research Methodology)$/i.test(t)) return 'methods'; if (/^(Results|Results and Discussions?)$/i.test(t)) return 'results';
      if (/^(Discussions?|Discussion and Conclusions?)$/i.test(t)) return 'discussion'; if (/^Conclusions?(\b.*)?$/i.test(t)) return 'conclusions'; return null; };
    const walk = (sec, depth, parentNum) => {
      const t = xFirst(sec, 'title'); const tt = txt(t); const id = sec.getAttribute('id') || '';
      if (!t) E('body', 'sections', sec, 'This <sec> has no <title>', '5.1');
      const num = (tt.match(/^(\d+(?:\.\d+)*)\.?\s/) || [])[1];
      if (depth <= 3 && num) { const want = 'sec' + num.split('.').join('dot') + sfx; if (!id) E('body', 'sections', sec, `Section “${clip(tt)}” has no id (should be ${want})`, '5.1: id="secXdotX-XXXX"'); else if (pid && id !== want) E('body', 'sections', sec, `Section “${clip(tt)}” has id="${id}"; it should be ${want}`, '5.1: id="secXdotX-XXXX"'); }
      if (depth === 1) { const want = secType(tt), have = sec.getAttribute('sec-type'); if (want && have !== want) E('body', 'sections', sec, `Section “${clip(tt)}” should have sec-type="${want}"${have ? ` (now "${have}")` : ''}`, '5.1 sec-type table'); else if (!want && have) C('body', 'sections', sec, `Section “${clip(tt)}” has sec-type="${have}"; other headings have no sec-type`, '5.1 sec-type table: Other → no sec-type'); }
      xEls(sec, 'sec').forEach(s => walk(s, depth + 1, num));
    };
    xEls(body, 'sec').forEach(s => walk(s, 1, null));
  }
  // figures, tables, equations, lists and other display elements, wherever they are
  const fNum = (lab, kind) => { const m = lab.match(new RegExp('^' + kind + '\\s+([A-Z]?)(\\d+)$')); return m ? { app: m[1], n: Number(m[2]) } : null; };
  const pad = (n, app) => app ? app + n : String(n).padStart(3, '0');
  xDesc(art, 'fig').forEach(f => {
    if (f.parentNode && f.parentNode.localName === 'fig-group') return;
    const id = f.getAttribute('id') || '', lab = txt(xFirst(f, 'label')); const kind = (lab.match(/^(Figure|Scheme|Chart|Graph)\b/) || [])[1];
    if (!lab) { C(partOf(f), 'floats', f, 'This <fig> has no <label>', '5.2'); return; }
    const pre = { Figure: 'f', Scheme: 'sch', Chart: 'ch', Graph: 'gr' }[kind]; const nn = kind ? fNum(lab, kind) : null;
    if (!kind || !nn) { E(partOf(f), 'floats', f, `<label>${lab}</label> should be “Figure/Scheme/Chart N”`, '5.2'); return; }
    const want = `${pid}-${pre}${nn.app ? '0' + nn.app + nn.n : pad(nn.n)}`; if (pid && id !== want) E(partOf(f), 'floats', f, `${lab}: id="${id}" should be ${want}`, '5.2: id="XXXX-f001", the number matches the label');
    if (!/^(float|anchor)$/.test(f.getAttribute('position') || '')) E(partOf(f), 'floats', f, `${lab}: position should be "float"`, '5.2');
    const cap = xFirst(f, 'caption'); if (!cap || !xFirst(cap, 'p')) E(partOf(f), 'floats', f, `${lab}: the caption should be <caption><p>…</p></caption>`, '5.2');
    const g = xFirst(f, 'graphic'); if (!g) E(partOf(f), 'floats', f, `${lab}: no <graphic>`, '5.2');
    else { const h = href(g); const gp = { Figure: 'g', Scheme: 'sch', Chart: 'ch', Graph: 'gr' }[kind]; const wantH = `${pid}-${gp}${nn.app ? '0' + nn.app + nn.n : pad(nn.n)}.tif`;
      if (pid && h.replace(/([0-9])[a-z]\.tif$/, '$1.tif') !== wantH && !(kind === 'Scheme' && h === `${pid}-g${pad(nn.n)}.tif`)) C(partOf(f), 'floats', g, `${lab}: the image is “${h}”, expected ${wantH}`, '5.2: xlink:href="XXXX-g001.tif"'); }
  });
  xDesc(art, 'table-wrap').forEach(t => {
    const id = t.getAttribute('id') || '', lab = txt(xFirst(t, 'label'));
    if (!lab) return; // a table without a label sits in the running text (questionnaire, appendix)
    const nn = fNum(lab, 'Table'); if (!nn) { E(partOf(t), 'floats', t, `<label>${lab}</label> should be “Table N”`, '5.2 Tables'); return; }
    const want = `${pid}-t${nn.app ? '0' + nn.app + nn.n : pad(nn.n)}`; if (pid && id !== want) E(partOf(t), 'floats', t, `${lab}: id="${id}" should be ${want}`, '5.2 Tables: id="XXXX-t001"');
    const oid = xFirst(t, 'object-id'); if (!oid) E(partOf(t), 'floats', t, `${lab}: no <object-id pub-id-type="pii">`, '5.2 Tables'); else { if (oid.getAttribute('pub-id-type') !== 'pii') E(partOf(t), 'floats', oid, `${lab}: <object-id> needs pub-id-type="pii"`, '5.2 Tables'); if (txt(oid) !== `${id}_${lab}`) E(partOf(t), 'floats', oid, `${lab}: <object-id> is “${txt(oid)}”, should be “${id}_${lab}”`, '5.2 Tables: object-id is “table id_table label”'); }
    if (!/^(float|anchor)$/.test(t.getAttribute('position') || '')) E(partOf(t), 'floats', t, `${lab}: position should be "float"`, '5.2 Tables');
    const cap = xFirst(t, 'caption'); if (!cap || !xFirst(cap, 'p')) E(partOf(t), 'floats', t, `${lab}: the caption should be <caption><p>…</p></caption>`, '5.2 Tables');
    const tb = xFirst(t, 'table'); if (!tb && !xFirst(t, 'graphic')) E(partOf(t), 'floats', t, `${lab}: no <table>`, '5.2 Tables');
    if (tb) { if (!xFirst(tb, 'tbody')) E(partOf(t), 'floats', tb, `${lab}: the table body should be in <tbody>`, '5.2 Tables');
      xDesc(tb, 'td').concat(xDesc(tb, 'th')).forEach(c => { const a = c.getAttribute('align'), v = c.getAttribute('valign'); if (a && !/^(left|right|center|justify|char)$/.test(a)) E(partOf(t), 'floats', c, `${lab}: align="${a}" is not left/right/center`, '5.2 Tables'); if (v && !/^(top|bottom|middle|baseline)$/.test(v)) E(partOf(t), 'floats', c, `${lab}: valign="${v}" is not top/bottom/middle`, '5.2 Tables'); });
      xDesc(tb, 'thead').forEach(h => xDesc(h, 'td').forEach(c => C(partOf(t), 'floats', c, `${lab}: a header cell is <td>; table header cells are <th>`, '5.2 Tables'))); }
    const ft = xFirst(t, 'table-wrap-foot'); if (ft) [...ft.children].forEach(k => { if (k.localName !== 'fn' && k.localName !== 'fn-group') E(partOf(t), 'floats', k, `${lab}: the footer should be <table-wrap-foot><fn><p>…</p></fn>`, '5.2 Tables'); else if (k.localName === 'fn' && !xFirst(k, 'p')) E(partOf(t), 'floats', k, `${lab}: footer text should be in <p> inside <fn>`, '5.2 Tables'); });
  });
  // the Figures and Tables section at the end of <back>: its title says what it holds
  const dob = back ? xEls(back, 'sec').find(s => s.getAttribute('sec-type') === 'display-objects') : null;
  if (dob) { const nF = xEls(dob, 'fig').length + xEls(dob, 'fig-group').length, nT = xEls(dob, 'table-wrap').length; const want = [nF ? (nF > 1 ? 'Figures' : 'Figure') : '', nT ? (nT > 1 ? 'Tables' : 'Table') : ''].filter(Boolean).join(' and '); const t = txt(xFirst(dob, 'title'));
    if (want && t !== want) E('back', 'floats', xFirst(dob, 'title') || dob, `The display-objects section has ${nF} figure(s) and ${nT} table(s); its title should be “${want}”, not “${t}”`, '5.2: “Figures and Tables”, “Figures” or “Tables”'); }
  else if (xDesc(art, 'fig').length + xDesc(art, 'table-wrap').filter(t => xFirst(t, 'label')).length && back) C('back', 'floats', back, 'No <sec sec-type="display-objects"> for the figures and tables', '5.2');
  // equations
  const mids = new Map(); xDesc(art, 'disp-formula').forEach(d => { const l = xFirst(d, 'label'); if (l && !/^\(\s*[A-Z]?\d+[a-z]?\s*\)$/.test(txt(l))) C(partOf(d), 'equations', l, `Equation label “${txt(l)}” is not in the form (1)`, '5.3'); const m = d.getElementsByTagNameNS(MMLNS, 'math')[0]; if (m && m.getAttribute('display') && m.getAttribute('display') !== 'block') E(partOf(d), 'equations', m, 'A display equation needs <mml:math display="block">', '5.3'); });
  xDesc(art, 'inline-formula').forEach(d => { const m = d.getElementsByTagNameNS(MMLNS, 'math')[0]; if (m && m.getAttribute('display') === 'block') E(partOf(d), 'equations', m, 'An inline equation has display="block"; remove it', '5.3 Inline Equation'); });
  [...X.getElementsByTagNameNS(MMLNS, 'math')].forEach(m => { const id = m.getAttribute('id'); if (!id) return; if (mids.has(id)) E(partOf(m), 'equations', m, `<mml:math id="${id}"> is used more than once`, '5.3: the id in <mml:math> is unique'); else mids.set(id, m); });
  // lists
  xDesc(art, 'list').forEach(l => { const ty = l.getAttribute('list-type'); if (!ty) E(partOf(l), 'lists', l, '<list> has no list-type', '5.8'); else if (!XC_LISTTYPE.has(ty)) E(partOf(l), 'lists', l, `list-type="${ty}" is not one of simple, bullet, order, alpha-lower, alpha-upper, roman-lower, roman-upper`, '5.8'); xEls(l, 'list-item').forEach(li => { if (!xFirst(li, 'p') && !xFirst(li, 'list')) E(partOf(l), 'lists', li, 'List item text should be in <p>', '5.8'); });
    // a default label written out (list-type="order" with 1., 2.) is not needed; a bullet list with other symbols needs list-type="simple" or <label>
    const labs = xEls(l, 'list-item').map(li => txt(xFirst(li, 'label'))).filter(Boolean);
    if (ty === 'bullet' && labs.some(s => s !== '•')) C(partOf(l), 'lists', l, `list-type="bullet" shows •, but the labels are “${labs[0]}”; check the list type`, '5.8 list-type table'); });
  // boxes, statements, speech, quotes
  xDesc(art, 'boxed-text').forEach(b => { const l = xFirst(b, 'label'); if (l && !/^Box\s+[A-Z]?\d+$/.test(txt(l))) C(partOf(b), 'floats', l, `Box label “${txt(l)}” is not “Box N”`, '5.6'); });
  xDesc(art, 'speech').forEach(s => { if (!xFirst(s, 'speaker')) E(partOf(s), 'sections', s, '<speech> has no <speaker>', '5.10'); });
  xDesc(art, 'statement').forEach(s => { if (!xFirst(s, 'label')) C(partOf(s), 'sections', s, '<statement> has no <label> (Theorem 1., Proof.)', '5.4'); });
  xDesc(art, 'graphic').concat(xDesc(art, 'inline-graphic')).forEach(g => { if (!href(g)) E(partOf(g), 'floats', g, `<${g.localName}> has no xlink:href`, '5.1 Picture'); else if (!/\.(tif|tiff|png|jpg|jpeg|gif|eps)$/i.test(href(g))) C(partOf(g), 'floats', g, `Image “${href(g)}” is not a .tif`, '5.1 Picture: XXXX-i001.tif'); });

  /* --- 6 back --- */
  if (back) {
    const keyOf = c => { const ln = c.localName, t = txt(xFirst(c, 'title')).toLowerCase().replace(/[’']/g, '’');
      if (ln === 'app-group') { const a = xFirst(c, 'app'); const at = txt(xFirst(a, 'title')); return /^Supplementary/i.test(at) ? 'supplementary materials' : 'appendix'; }
      if (ln === 'ack') return 'acknowledgments'; if (ln === 'glossary') return 'glossary'; if (ln === 'ref-list') return 'references'; if (ln === 'fn-group') return /publisher/i.test(c.textContent) ? 'publisher’s note' : null;
      if (ln === 'sec' && c.getAttribute('sec-type') === 'display-objects') return 'figures and tables';
      if (ln === 'notes') { if (c.getAttribute('notes-type') === 'COI-statement' || /^conflicts? of interest/.test(t)) return 'conflicts of interest'; const k = XC_BACK_ORDER.find(k => t.startsWith(k)); return k || null; }
      return null; };
    // the longest run already in order stays; each part outside it is reported once (the Publisher's Note has its own check below)
    const seqB = [...back.children].map(c => ({ c, k: keyOf(c) })).filter(o => o.k && o.k !== 'publisher’s note').map(o => ({ ...o, i: XC_BACK_ORDER.indexOf(o.k) }));
    const len = seqB.map(() => 1), from = seqB.map(() => -1);
    seqB.forEach((o, x) => { for (let y = 0; y < x; y++) if (seqB[y].i <= o.i && len[y] + 1 > len[x]) { len[x] = len[y] + 1; from[x] = y; } });
    const keepB = new Set(); for (let x = len.indexOf(Math.max(0, ...len)); x >= 0; x = from[x]) keepB.add(x);
    const cap1 = k => k.replace(/\b[a-z]/g, ch => ch.toUpperCase()).replace(/\b(And|Of)\b/g, w => w.toLowerCase());
    seqB.forEach((o, x) => { if (keepB.has(x)) return;
      const nx = seqB.find((q, y) => keepB.has(y) && q.i > o.i), pv = [...seqB].reverse().find((q, y) => keepB.has(seqB.length - 1 - y) && q.i < o.i);
      E('back', 'back', o.c, `“${cap1(o.k)}” is out of order: it should come ${nx ? `before “${cap1(nx.k)}”` : `after “${cap1(pv.k)}”`}`, '6: sequence of the <back> part (Supplementary Materials, Author Contributions, Institutional Review Board Statement, Informed Consent Statement, Data Availability Statement, Acknowledgments, Conflicts of Interest, Glossary, Appendix, References, Figures and Tables, Publisher’s Note)'); });
    // notes and titles
    xEls(back, 'notes').forEach(n => { const t = xFirst(n, 'title'); if (!t || !txt(t)) E('back', 'back', n, 'This <notes> has no <title>', '6.2'); if (/^conflicts? of interest/i.test(txt(t)) && n.getAttribute('notes-type') !== 'COI-statement') E('back', 'back', n, 'Conflicts of Interest needs <notes notes-type="COI-statement">', '6.2'); if (!xFirst(n, 'p') && !xFirst(n, 'list')) E('back', 'back', n, `${txt(t) || 'This part'}: the text should be in <p>`, '6.2'); });
    xEls(back, 'ack').forEach(a => { const t = txt(xFirst(a, 'title')); if (t !== 'Acknowledgments') E('back', 'back', a, `<ack> title should be “Acknowledgments”${t ? `, not “${t}”` : ''}`, '6.3'); });
    xEls(back, 'glossary').forEach(g => { if (!xFirst(g, 'title')) E('back', 'back', g, '<glossary> has no <title> (Abbreviations, Nomenclature)', '6.4'); });
    // supplementary materials and appendices
    const groups = xEls(back, 'app-group'); if (groups.length > 2) E('back', 'back', groups[2], 'Appendices should share one <app-group>', '6.5');
    let supp = false; let appN = 0;
    groups.forEach(g => xEls(g, 'app').forEach(a => { const t = txt(xFirst(a, 'title')); const id = a.getAttribute('id') || '';
      if (/^Supplementary/i.test(t)) { supp = true; if (pid && id !== 'app1' + sfx) E('back', 'back', a, `Supplementary Materials: id="${id}" should be app1${sfx}`, '6.1'); if (!xDesc(a, 'supplementary-material').length && !xDesc(a, 'ext-link').length && !xDesc(a, 'uri').length) E('back', 'back', a, 'Supplementary Materials: add <supplementary-material xlink:href="XXXX-s001.zip"/> before </app>', '6.1'); xDesc(a, 'supplementary-material').forEach(s => { if (pid && !/-s\d{3}\.\w+$/.test(href(s))) C('back', 'back', s, `Supplementary file “${href(s)}” is not named XXXX-s001.zip`, '6.1'); }); return; }
      appN++; const want = 'app' + (appN + (supp ? 1 : 0)) + sfx; if (pid && id !== want) E('back', 'back', a, `${t || 'Appendix'}: id="${id}" should be ${want}${supp ? ' (with Supplementary Materials the appendices start at app2)' : ''}`, '6.5');
      if (!/^Appendix\s+[A-Z]\b/.test(t)) C('back', 'back', a, `Appendix title “${t}” is not “Appendix A”`, '6.5'); }));
    // references
    const rl = xFirst(back, 'ref-list');
    if (!rl) C('back', 'ref', back, 'No <ref-list>', '6.6');
    else {
      const refs = xEls(rl, 'ref'); const hasNote = refs.some(r => xFirst(r, 'note')); const t = txt(xFirst(rl, 'title'));
      if (hasNote ? t !== 'References and Notes' : t !== 'References') E('ref', 'ref', rl, `The reference list title should be “${hasNote ? 'References and Notes' : 'References'}”${t ? `, not “${t}”` : ''}`, '6.6');
      const cited = new Set(); xDesc(art, 'xref').forEach(x => { if (x.getAttribute('ref-type') === 'bibr') (x.getAttribute('rid') || '').split(/\s+/).forEach(r => cited.add(r)); });
      const dois = new Map();
      refs.forEach((r, k) => {
        const n = k + 1; const id = r.getAttribute('id') || ''; const lab = txt(xFirst(r, 'label')); const R = `Reference ${n}`;
        if (pid && id !== `B${n}${sfx}`) E('ref', 'ref', r, `${R}: id="${id}" should be B${n}${sfx}`, '6.6: <ref id="BX-XXXX">');
        if (lab !== `${n}.`) E('ref', 'ref', xFirst(r, 'label') || r, `${R}: <label>${lab}</label> should be <label>${n}.</label>`, '6.6');
        if (id && !cited.has(id)) C('ref', 'ref', r, `${R} is not cited in the text (no <xref rid="${id}">)`, '6.6');
        const cits = xDesc(r, 'element-citation').concat(xDesc(r, 'mixed-citation'));
        if (!cits.length && !xFirst(r, 'note')) E('ref', 'ref', r, `${R}: no <element-citation>`, '6.6');
        cits.forEach(c => {
          const ty = c.getAttribute('publication-type') || ''; const src = txt(xFirst(c, 'source'));
          if (!XC_PUBTYPE.has(ty)) E('ref', 'ref', c, `${R}: publication-type="${ty}" is not one of journal, book, confproc, thesis, patent, web, other, standard, commun, gov`, '6.6 publication types');
          // government links and authors
          const links = xDesc(c, 'ext-link').map(href).concat(xDesc(c, 'uri').map(u => href(u) || txt(u)));
          if (ty === 'web' && links.some(h => /^(?:https?:\/\/)?[^/]*\.(gov|go)(\.[a-z]{2})?(\/|$)/i.test(h))) C('ref', 'ref', c, `${R}: the link is a government site (.gov/.go.xx); publication-type should be "gov"`, '6.6 Online Resources comment 2');
          // journals: arXiv, bioRxiv/medRxiv, PLoS/BMC/Frontiers
          if (ty === 'journal') {
            if (/^arxiv$/i.test(src) && !xFirst(c, 'elocation-id') && !xDesc(c, 'pub-id').some(p => /arxiv/i.test(p.getAttribute('pub-id-type') || ''))) E('ref', 'ref', c, `${R}: arXiv number should be in <elocation-id>`, '6.6 Journal comment 4');
            xDesc(c, 'pub-id').forEach(p => { if (/^(biorxiv|medrxiv)$/i.test(p.getAttribute('pub-id-type') || '')) E('ref', 'ref', p, `${R}: <pub-id pub-id-type="${p.getAttribute('pub-id-type')}"> fails PMC → use <comment>${p.getAttribute('pub-id-type')}:${txt(p)}</comment>`, '6.6 Journal comment 4'); });
            if (/^(PLoS|BMC|Front\.)/.test(src) && xFirst(c, 'fpage') && !xFirst(c, 'elocation-id')) C('ref', 'ref', c, `${R}: ${src} uses article numbers; the page should be in <elocation-id>`, '6.6 Journal comment 5');
          }
          // numbered editions are “1st ed.”, “2nd ed.”, “3rd ed.”; others (“rev. ed.”, “Centennial ed.”) stay as they are
          xEls(c, 'edition').forEach(e => { const v = txt(e); const ORD = /^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b/i;
            if (/\d/.test(v) || ORD.test(v)) { if (!/^\d+(st|nd|rd|th) ed\.$/.test(v) || !/^(\d*1[123]th|\d*1st|\d*2nd|\d*3rd|\d*[04-9]th)/.test(v.replace(/^(\d*)(1[123])(st|nd|rd)/, '$1$2x'))) E('ref', 'ref', e, `${R}: <edition>${v}</edition> should be written like “2nd ed.”`, '6.6 Book comment 6: “1st ed.”, “2nd ed.”, “3rd ed.”'); }
            else if (!/\bed\.$/.test(v)) C('ref', 'ref', e, `${R}: <edition>${v}</edition> does not end with “ed.”`, '6.6 Book comment 6'); });
          // names
          xEls(c, 'person-group').forEach(pg => { if (!pg.getAttribute('person-group-type')) E('ref', 'ref', pg, `${R}: <person-group> has no person-group-type`, '6.6');
            xEls(pg, 'name').forEach(nm => { const s = txt(xFirst(nm, 'surname')), g = txt(xFirst(nm, 'given-names'));
              if (/\bet al\.?/i.test(s + ' ' + g)) E('ref', 'ref', nm, `${R}: “et al.” in a name → <etal/>`, '6.6 tips c');
              if (/^(Jr|Sr|II|III|IV|2nd|3rd)\.?$/.test(g.split(/[\s,]+/).pop()) && g.split(/\s+/).length > 1) E('ref', 'ref', nm, `${R}: “${g.split(/[\s,]+/).pop()}” in <given-names> → <suffix>`, '6.6 tips a');
              if (/^(Dr|Sir|Mr|Ms|Mrs|Prof)\.?\s/.test(g)) E('ref', 'ref', nm, `${R}: “${g.split(/\s/)[0]}” in <given-names> → <prefix>`, '6.6 tips b'); });
            xEls(pg, 'collab').forEach(cb => { if (/\bet al\.?\s*$/.test(txt(cb)) && !/\[/.test(txt(cb))) C('ref', 'ref', cb, `${R}: “et al.” inside <collab>; use <etal/>`, '6.6 tips c'); }); });
          // identifiers
          xDesc(c, 'pub-id').forEach(p => { const pt = p.getAttribute('pub-id-type'), v = txt(p);
            if (pt === 'doi') { if (/^(https?:|doi:|dx\.)/i.test(v)) E('ref', 'ref', p, `${R}: <pub-id pub-id-type="doi"> should hold only the DOI (10.…), not “${v.slice(0, 30)}”`, '6.6 Common Usage'); else if (!/^10\.\d{4,9}\//.test(v)) E('ref', 'ref', p, `${R}: “${v}” is not a DOI`, '6.6 Common Usage'); else { const k2 = v.toLowerCase(); if (dois.has(k2)) C('ref', 'ref', p, `${R} has the same DOI as reference ${dois.get(k2)}`, '6.6'); else dois.set(k2, n); } }
            if (pt === 'pmid' && !/^\d+$/.test(v)) E('ref', 'ref', p, `${R}: PMID “${v}” should be digits only`, '6.6 Common Usage');
            if (pt === 'pmcid' && !/^PMC\d+$/.test(v)) E('ref', 'ref', p, `${R}: PMCID “${v}” should be PMC followed by digits`, '6.6 Common Usage'); });
          // pages, years, access dates, links
          const fp = txt(xFirst(c, 'fpage')), lp = txt(xFirst(c, 'lpage')); if (/^\d+$/.test(fp) && /^\d+$/.test(lp) && Number(lp) < Number(fp)) C('ref', 'ref', c, `${R}: last page ${lp} is before first page ${fp}`, '6.6');
          xEls(c, 'year').forEach(y => { if (!/^\d{4}[a-z]?(?:[–\-]\d{2,4}[a-z]?)?$/.test(txt(y)) && !/^n\.d\.$/i.test(txt(y))) C('ref', 'ref', y, `${R}: <year>${txt(y)}</year> is not a year`, '6.6'); });
          xEls(c, 'date-in-citation').forEach(d => { const iso = d.getAttribute('iso-8601-date') || ''; const m = txt(d).match(/(\d{1,2})\s+([A-Z][a-z]+)\s+(\d{4})/); const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
            if (d.getAttribute('content-type') !== 'access-date') E('ref', 'ref', d, `${R}: <date-in-citation> needs content-type="access-date"`, '6.6 Online Resources');
            if (m && MON.includes(m[2])) { const want = `${m[3]}-${String(MON.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; if (iso !== want) E('ref', 'ref', d, `${R}: iso-8601-date="${iso}" does not match “${txt(d)}” (should be ${want})`, '6.6 Online Resources'); } });
          xDesc(c, 'ext-link').forEach(l => { if (!href(l)) E('ref', 'ref', l, `${R}: <ext-link> has no xlink:href`, '6.6 Online Resources comment 1'); else if (l.getAttribute('ext-link-type') !== 'uri' && l.getAttribute('ext-link-type') !== 'doi') C('ref', 'ref', l, `${R}: <ext-link> should have ext-link-type="uri"`, '6.6'); });
        });
      });
    }
    // footnotes and the Publisher's Note
    const fns = xEls(back, 'fn-group'); const pn = fns.find(g => /Publisher[’']s Note/i.test(g.textContent));
    if (!pn) C('back', 'back', back, 'No Publisher’s Note (<fn-group><fn><p><bold>Publisher’s Note:</bold> …)', '6.8');
    else if (back.lastElementChild !== pn) E('back', 'back', pn, 'The Publisher’s Note should be the last part, right before </back>', '6.8 position');
    xDesc(back, 'fn').forEach(f => { if (f.closest && f.closest('table-wrap-foot')) return; if (!xFirst(f, 'p')) E('back', 'back', f, 'Footnote text should be in <p>', '6.8'); });
  }
  F.sort((a, b) => (a.line || 0) - (b.line || 0));
  const stats = { elements: all.length, refs: back ? xDesc(xFirst(back, 'ref-list'), 'ref').length : 0, figs: xDesc(art, 'fig').length, tables: xDesc(art, 'table-wrap').length, eqs: X.getElementsByTagNameNS(MMLNS, 'math').length, pid };
  return { findings: F, stats };
}
