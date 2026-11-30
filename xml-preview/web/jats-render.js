// Turns one MDPI JATS XML file into the parts of an article page laid out like an MDPI article
// web page: section list (left), the article (centre), editor/history/figures (right).
// Everything is built with DOM calls; nothing from the XML is ever parsed as HTML.
/* global MathConvert */
/* exported JatsRender */
var JatsRender = (function () {
  'use strict';
  var XLINK = 'http://www.w3.org/1999/xlink';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  // Named entities that a JATS file may use without its DTD (the browser does not read the DTD).
  var ENTITIES = { nbsp: 160, ndash: 8211, mdash: 8212, lsquo: 8216, rsquo: 8217, ldquo: 8220, rdquo: 8221, hellip: 8230,
    deg: 176, plusmn: 177, times: 215, divide: 247, micro: 181, middot: 183, copy: 169, reg: 174, trade: 8482, minus: 8722,
    le: 8804, ge: 8805, ne: 8800, asymp: 8776, infin: 8734, sim: 8764, prime: 8242, Prime: 8243, alpha: 945, beta: 946,
    gamma: 947, delta: 948, epsilon: 949, mu: 956, pi: 960, sigma: 963, tau: 964, lambda: 955, theta: 952, omega: 969,
    Delta: 916, Omega: 937, Sigma: 931, bull: 8226, dagger: 8224, Dagger: 8225, sect: 167, para: 182, thinsp: 8201,
    ensp: 8194, emsp: 8195, zwj: 8205, zwnj: 8204, shy: 173, laquo: 171, raquo: 187, frac12: 189, sup2: 178, sup3: 179 };

  /** Parses the XML. Returns {doc} or {error, line, column}. */
  function parse(text) {
    var fixed = text.replace(/&([A-Za-z][A-Za-z0-9]*);/g, function (m, n) {
      if (/^(amp|lt|gt|quot|apos)$/.test(n)) return m;
      return ENTITIES[n] ? '&#' + ENTITIES[n] + ';' : m;
    });
    var doc = new DOMParser().parseFromString(fixed, 'application/xml');
    var err = doc.getElementsByTagName('parsererror')[0];
    if (err) {
      var msg = err.textContent.replace(/\s+/g, ' ').trim();
      var lm = /line (\d+)(?: at column | column )?(\d+)?/i.exec(msg);
      msg = msg.replace(/^This page contains the following errors:\s*/i, '').replace(/Below is a rendering of the page.*$/i, '').trim();
      return { error: msg, line: lm ? +lm[1] : null, column: lm && lm[2] ? +lm[2] : null };
    }
    if (!doc.documentElement || doc.documentElement.localName !== 'article')
      return { error: 'The root element is <' + (doc.documentElement ? doc.documentElement.localName : '?') + '>, not <article>. This does not look like a JATS article.' };
    return { doc: doc };
  }

  // ---------- small helpers ----------
  function h(tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'cls') e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    for (var i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  /** add(parent, child, child, ...): appends strings, nodes and arrays of them; skips null/false. */
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false || c === '') continue;
      if (Array.isArray(c)) { c.forEach(function (x) { add(parent, x); }); continue; }
      parent.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return parent;
  }
  function kids(node, name) {
    var out = [];
    if (!node) return out;
    for (var c = node.firstElementChild; c; c = c.nextElementSibling) if (!name || c.localName === name) out.push(c);
    return out;
  }
  function kid(node, name) { return kids(node, name)[0] || null; }
  function path(node) {
    for (var i = 1; i < arguments.length && node; i++) node = kid(node, arguments[i]);
    return node;
  }
  function text(node) { return node ? node.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function href(node) { return node ? (node.getAttributeNS(XLINK, 'href') || node.getAttribute('xlink:href') || node.getAttribute('href') || '') : ''; }
  function date(d, withDay) {
    if (!d) return '';
    var day = text(kid(d, 'day')), m = +text(kid(d, 'month')), y = text(kid(d, 'year'));
    return [withDay !== false && day ? +day : '', m ? MONTHS[m - 1] : '', y].filter(Boolean).join(' ');
  }
  function stripNumber(t) { return t.replace(/^\s*(?:[A-Z]\.?|\d+(?:\.\d+)*)\.?\s+(?=\S)/, ''); }

  // ---------- the renderer ----------
  function Renderer(doc, opts) {
    this.doc = doc;
    this.opts = opts || {};
    this.root = doc.documentElement;
    this.front = kid(this.root, 'front');
    this.meta = path(this.root, 'front', 'article-meta');
    this.body = kid(this.root, 'body');
    this.back = kid(this.root, 'back');
    this.ids = {};          // id -> XML element
    this.floats = {};       // id of fig / table-wrap / boxed-text waiting in display-objects -> XML element
    this.floatOwner = {};   // id of a fig inside a fig-group -> id of the group
    this.placed = {};       // float ids already placed
    this.figures = [];      // {id, label, src} for the sidebar
    this.nav = [];          // {id, title}
    this.notes = [];        // things worth telling the user: {kind, text, target}
    this.refText = {};      // ref id -> plain text, for xref tooltips
    var all = doc.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) {
      var id = all[i].getAttribute('id');
      if (id) this.ids[id] = all[i];
    }
  }

  Renderer.prototype.run = function () {
    var self = this;
    // Floats that MDPI keeps at the end (<sec sec-type="display-objects">) are shown where first cited.
    var displaySecs = [];
    var secs = this.root.getElementsByTagName('sec');
    for (var i = 0; i < secs.length; i++) if (secs[i].getAttribute('sec-type') === 'display-objects') displaySecs.push(secs[i]);
    displaySecs.forEach(function (s) {
      kids(s).forEach(function (f) {
        if (!/^(fig|fig-group|table-wrap|table-wrap-group|boxed-text|supplementary-material)$/.test(f.localName)) return;
        var id = f.getAttribute('id') || ('float-' + Object.keys(self.floats).length);
        self.floats[id] = f;
        kids(f).forEach(function (inner) { if (inner.getAttribute('id')) self.floatOwner[inner.getAttribute('id')] = id; });
      });
    });
    this.displaySecs = displaySecs;
    kids(this.back, 'ref-list').forEach(function (rl) {
      kids(rl, 'ref').forEach(function (r) { self.refText[r.getAttribute('id')] = text(r).replace(/^\d+\.\s*/, ''); });
    });

    var main = h('article', { cls: 'art' });
    add(main, this.header());
    add(main, this.abstract());
    var bodyEl = h('div', { cls: 'art-body' });
    if (this.body) this.blocks(this.body, bodyEl, 1, true);
    // Floats never cited in the text
    Object.keys(this.floats).forEach(function (id) {
      if (self.placed[id]) return;
      self.placed[id] = true;
      var f = self.float(self.floats[id]);
      if (f) { f.classList.add('uncited'); add(f, h('div', { cls: 'warn-tag', text: 'Not cited in the text' })); add(bodyEl, f); }
      self.notes.push({ kind: 'warn', text: (text(kid(self.floats[id], 'label')) || id) + ' is not cited in the text', target: id });
    });
    add(main, bodyEl);
    add(main, this.backMatter());
    this.checkXrefs(main);

    return { main: main, nav: this.navList(), side: this.sidebar(), top: this.topBar(), notes: this.notes, title: text(path(this.meta, 'title-group', 'article-title')) };
  };

  // ---------- top bar: journal / volume / issue / DOI ----------
  Renderer.prototype.topBar = function () {
    var jm = path(this.front, 'journal-meta');
    var journal = text(path(jm, 'journal-title-group', 'journal-title')) || text(kid(jm, 'journal-id'));
    var vol = text(kid(this.meta, 'volume')), iss = text(kid(this.meta, 'issue'));
    var doi = this.doi();
    var crumbs = h('div', { cls: 'crumbs' }, ['Journals', journal, vol && 'Volume ' + vol, iss && 'Issue ' + iss].filter(Boolean).map(function (c, i) {
      return [i ? h('span', { cls: 'sep', text: '›' }) : null, h('span', { text: c })];
    }), doi ? [h('span', { cls: 'sep', text: '›' }), h('span', { cls: 'link', text: 'https://doi.org/' + doi })] : null);
    var jr = h('div', { cls: 'journal-row' }, h('span', { cls: 'j-badge', text: (journal || '?').charAt(0).toUpperCase() }), h('span', { cls: 'j-name', text: journal }));
    return [crumbs, jr];
  };

  Renderer.prototype.doi = function () {
    var ids = kids(this.meta, 'article-id');
    for (var i = 0; i < ids.length; i++) if (ids[i].getAttribute('pub-id-type') === 'doi') return text(ids[i]);
    return '';
  };

  // ---------- title, authors, affiliations, citation ----------
  Renderer.prototype.header = function () {
    var self = this, m = this.meta, out = [];
    var type = text(path(m, 'article-categories', 'subj-group', 'subject')) || 'Article';
    var epub = null;
    kids(m, 'pub-date').forEach(function (d) { if (/epub|pub/.test(d.getAttribute('pub-type') || d.getAttribute('date-type') || '') && !epub) epub = d; });
    out.push(h('div', { cls: 'meta-row' }, h('span', { cls: 'badge', text: type }), h('span', { cls: 'oa', title: 'Open access', text: '' }), h('span', { cls: 'pubdate', text: date(epub) })));

    var titleEl = h('h1', { cls: 'title' });
    this.inline(path(m, 'title-group', 'article-title'), titleEl);
    out.push(titleEl);

    // Authors
    var authors = h('div', { cls: 'authors' });
    var list = [];
    kids(m, 'contrib-group').forEach(function (g) {
      kids(g, 'contrib').forEach(function (c) { if ((c.getAttribute('contrib-type') || 'author') === 'author') list.push(c); });
    });
    var affs = this.affs();
    list.forEach(function (c, i) {
      if (i) add(authors, i === list.length - 1 ? ' and ' : ', ');
      var span = h('span', { cls: 'author' });
      var collab = kid(c, 'collab');
      add(span, h('span', { cls: 'aname', text: collab ? text(collab) : self.personName(kid(c, 'name') || kid(c, 'name-alternatives')) }));
      var sups = [];
      kids(c, 'xref').forEach(function (x) {
        var t = text(x);
        if (x.getAttribute('ref-type') === 'aff' && affs.length < 2 && /^\d+$/.test(t)) return; // one affiliation: MDPI shows no number
        sups.push(self.xref(x));
      });
      if (sups.length) {
        var sup = h('sup');
        sups.forEach(function (s, j) { if (j && /^\d/.test(s.textContent) && /\d$/.test(sup.textContent)) add(sup, ','); add(sup, s); });
        add(span, sup);
      }
      var orcid = kids(c, 'contrib-id').filter(function (x) { return x.getAttribute('contrib-id-type') === 'orcid'; })[0];
      if (orcid) add(span, h('span', { cls: 'orcid', title: 'ORCID ' + text(orcid), text: 'iD' }));
      var obo = kid(c, 'on-behalf-of');
      if (obo) add(span, ' ' + text(obo));
      add(authors, span);
    });
    out.push(authors);

    // Affiliations and author notes
    var affBox = h('div', { cls: 'affs' });
    affs.forEach(function (a) {
      var row = h('div', { cls: 'aff', id: a.getAttribute('id') });
      var lab = kid(a, 'label');
      if (lab && affs.length > 1) add(row, h('sup', { text: text(lab) }));
      var body = h('span');
      // e-mails are kept (the MDPI web page hides them, but they are part of the XML to check)
      self.inline(a, body, { skip: { label: 1, 'institution-id': 1 } });
      add(row, body);
      add(affBox, row);
    });
    var an = kid(m, 'author-notes');
    if (an) kids(an).forEach(function (n) {
      var row = h('div', { cls: 'aff note', id: n.getAttribute('id') });
      var lab = kid(n, 'label');
      if (lab) add(row, h('sup', { text: text(lab) }));
      var body = h('span');
      if (n.localName === 'corresp') {
        add(body, 'Author to whom correspondence should be addressed.');
        var emails = n.getElementsByTagName('email');
        if (emails.length) add(body, h('span', { cls: 'muted', text: ' (' + Array.prototype.map.call(emails, text).join(', ') + ')' }));
      } else self.inline(n, body, { skip: { label: 1 }, unwrapP: true });
      add(row, body);
      add(affBox, row);
    });
    out.push(affBox);

    // Citation line: Journal Year, Vol(Issue), eloc; https://doi.org/...
    var jm = path(this.front, 'journal-meta');
    var abbrev = '';
    kids(path(jm, 'journal-title-group'), 'abbrev-journal-title').forEach(function (a) { if (!abbrev || a.getAttribute('abbrev-type') === 'publisher') abbrev = text(a); });
    abbrev = abbrev || text(path(jm, 'journal-title-group', 'journal-title'));
    var year = epub ? text(kid(epub, 'year')) : '';
    var vol = text(kid(m, 'volume')), iss = text(kid(m, 'issue')), eloc = text(kid(m, 'elocation-id')) || [text(kid(m, 'fpage')), text(kid(m, 'lpage'))].filter(Boolean).join('–');
    var doi = this.doi();
    out.push(h('div', { cls: 'cite-line' }, h('em', { cls: 'u', text: abbrev }), ' ', h('b', { text: year }), ', ',
      h('em', { text: vol }), iss ? '(' + iss + ')' : '', eloc ? ', ' + eloc : '', doi ? '; https://doi.org/' + doi : ''));
    return out;
  };

  Renderer.prototype.personName = function (n) {
    if (!n) return '';
    if (n.localName === 'name-alternatives') n = kid(n, 'name') || n;
    var parts = [text(kid(n, 'prefix')), text(kid(n, 'given-names')), text(kid(n, 'surname'))].filter(Boolean).join(' ');
    var suf = text(kid(n, 'suffix'));
    return suf ? parts + ' ' + suf : parts || text(n);
  };

  Renderer.prototype.affs = function () {
    var out = kids(this.meta, 'aff');
    kids(this.meta, 'contrib-group').forEach(function (g) { out = out.concat(kids(g, 'aff')); });
    return out;
  };

  // ---------- abstract & keywords ----------
  Renderer.prototype.abstract = function () {
    var self = this, out = [];
    kids(this.meta, 'abstract').forEach(function (a) {
      var at = a.getAttribute('abstract-type');
      var t = kid(a, 'title');
      var title = t ? text(t) : (at === 'graphical' ? 'Graphical Abstract' : 'Abstract');
      var id = at ? 'abs-' + at : 'abstract';
      var sec = h('section', { cls: 'abs', id: id }, h('h2', { text: title }));
      kids(a).forEach(function (c) {
        if (c.localName === 'title') return;
        if (c.localName === 'sec') { // structured abstract: bold heading run into the paragraph
          var p = h('div', { cls: 'p' });
          var st = kid(c, 'title');
          if (st) add(p, h('b', { text: text(st) + (/[:.]$/.test(text(st)) ? ' ' : ': ') }));
          kids(c).forEach(function (cc) { if (cc.localName !== 'title') self.inline(cc, p); });
          add(sec, p);
        } else self.block(c, sec, 2);
      });
      self.nav.push({ id: id, title: title });
      out.push(sec);
    });
    kids(this.meta, 'trans-abstract').forEach(function (a) {
      var sec = h('section', { cls: 'abs' }, h('h2', { text: text(kid(a, 'title')) || 'Abstract' }));
      kids(a).forEach(function (c) { if (c.localName !== 'title') self.block(c, sec, 2); });
      out.push(sec);
    });
    kids(this.meta, 'kwd-group').forEach(function (g) {
      var t = kid(g, 'title');
      var p = h('div', { cls: 'kwd' }, h('b', { text: (t ? text(t).replace(/:$/, '') : 'Keywords') + ': ' }));
      kids(g, 'kwd').forEach(function (k, i) { if (i) add(p, '; '); self.inline(k, p); });
      out.push(p);
    });
    return out;
  };

  // ---------- body blocks ----------
  /** Renders the block children of node into out. level = heading level for <sec>. */
  Renderer.prototype.blocks = function (node, out, level, top) {
    var self = this;
    kids(node).forEach(function (c) { self.block(c, out, level, top); });
  };

  Renderer.prototype.block = function (c, out, level, top) {
    var self = this, name = c.localName, el;
    switch (name) {
      case 'sec':
        if (c.getAttribute('sec-type') === 'display-objects') return;
        add(out, this.section(c, level, top));
        return;
      case 'title': case 'label': case 'object-id': return;
      case 'p':
        el = h('div', { cls: 'p', id: c.getAttribute('id') });
        this.inline(c, el);
        add(out, el);
        this.placeFloatsCitedIn(c, out);
        return;
      case 'fig': case 'fig-group': case 'table-wrap': case 'table-wrap-group': case 'boxed-text':
        el = this.float(c);
        var id = c.getAttribute('id');
        if (id) this.placed[id] = true;
        add(out, el);
        return;
      default:
        el = this.blockEl(c, level);
        if (el) add(out, el);
    }
  };

  Renderer.prototype.section = function (c, level, top) {
    var self = this;
    var id = c.getAttribute('id');
    var t = kid(c, 'title'), lab = kid(c, 'label');
    var sec = h('section', { cls: 'sec lvl' + level, id: id });
    var hn = h('h' + Math.min(level + 1, 6), { cls: 'sec-title' });
    if (lab) add(hn, text(lab) + ' ');
    if (t) this.inline(t, hn);
    if (t || lab) add(sec, hn);
    if (top && level === 1 && (t || lab)) this.nav.push({ id: id || this.autoId(sec), title: stripNumber(text(t)) || text(lab) });
    kids(c).forEach(function (k) { self.block(k, sec, level + 1); });
    return sec;
  };

  Renderer.prototype.autoId = function (el) { var id = 'x-' + Math.random().toString(36).slice(2, 9); el.id = id; return id; };

  /** Blocks other than sec/p/floats. Returns an element or null. */
  Renderer.prototype.blockEl = function (c, level) {
    var self = this, name = c.localName, el;
    switch (name) {
      case 'list': return this.list(c);
      case 'disp-formula': return this.dispFormula(c);
      case 'disp-formula-group': el = h('div', { cls: 'formula-group', id: c.getAttribute('id') }); this.blocks(c, el, level); return el;
      case 'disp-quote':
        el = h('blockquote', { id: c.getAttribute('id') });
        kids(c).forEach(function (k) {
          if (k.localName === 'attrib') { var a = h('div', { cls: 'attrib' }); self.inline(k, a); add(el, a); } else self.block(k, el, level);
        });
        return el;
      case 'statement': {
        el = h('div', { cls: 'statement', id: c.getAttribute('id') });
        var head = h('div', { cls: 'st-head' });
        var lab = kid(c, 'label'), t = kid(c, 'title');
        if (lab) { var b = h('b'); this.inline(lab, b); add(head, b, ' '); }
        if (t) { var ti = h('i'); this.inline(t, ti); add(head, ti); }
        if (lab || t) add(el, head);
        this.blocks(c, el, level);
        return el;
      }
      case 'def-list': {
        el = h('dl', { cls: 'def-list', id: c.getAttribute('id') });
        var dt0 = kid(c, 'title'); if (dt0) { var tt = h('div', { cls: 'cap' }); this.inline(dt0, tt); add(el, tt); }
        kids(c, 'def-item').forEach(function (di) {
          var dt = h('dt'), dd = h('dd');
          self.inline(kid(di, 'term'), dt);
          kids(kid(di, 'def')).forEach(function (p) { self.inline(p, dd); });
          add(el, dt, dd);
        });
        return el;
      }
      case 'array': return this.table(c, 'array');
      case 'table': return this.table(c);
      case 'preformat': return h('pre', { cls: 'pre', text: c.textContent });
      case 'speech': {
        el = h('div', { cls: 'speech' });
        var sp = kid(c, 'speaker');
        if (sp) add(el, h('b', { text: text(sp) + ': ' }));
        kids(c).forEach(function (k) { if (k.localName !== 'speaker') self.inline(k, el); });
        return el;
      }
      case 'verse-group':
        el = h('div', { cls: 'verse' });
        kids(c).forEach(function (k) { var l = h('div'); self.inline(k, l); add(el, l); });
        return el;
      case 'supplementary-material': return this.supp(c);
      case 'graphic': return this.graphic(c, 'block-graphic');
      case 'alternatives': return this.alternatives(c);
      case 'fn-group': case 'fn': {
        el = h('div', { cls: 'fn-group' });
        (name === 'fn' ? [c] : kids(c, 'fn')).forEach(function (f) { add(el, self.footnote(f)); });
        return el;
      }
      case 'ref-list': return this.refList(c);
      case 'glossary': case 'notes': case 'ack': case 'app': case 'app-group': case 'bio':
        return this.backSection(c, 2);
      case 'mml:math': case 'math': return this.math(c, true);
      default:
        // Unknown block: show its content so nothing in the XML is hidden.
        el = h('div', { cls: 'unknown', title: '<' + c.nodeName + '>' });
        this.inline(c, el);
        return el;
    }
  };

  Renderer.prototype.list = function (c) {
    var self = this;
    var type = (c.getAttribute('list-type') || 'bullet').trim();
    var ordered = /^(order|alpha|roman)/.test(type);
    var css = { order: 'decimal', 'alpha-lower': 'lower-alpha', 'alpha-upper': 'upper-alpha', 'roman-lower': 'lower-roman', 'roman-upper': 'upper-roman', bullet: 'disc', simple: 'none' }[type];
    var el = h(ordered ? 'ol' : 'ul', { cls: 'list list-' + type.replace(/[^a-z-]/g, ''), id: c.getAttribute('id') });
    if (css) el.style.listStyleType = css;
    var t = kid(c, 'title'); var lab = kid(c, 'label');
    var wrap = el;
    if (t) { wrap = h('div', { cls: 'list-wrap' }); var tt = h('div', { cls: 'cap' }); this.inline(t, tt); add(wrap, tt, el); }
    var hasLabels = kids(c, 'list-item').some(function (li) { return kid(li, 'label'); });
    if (hasLabels) el.classList.add('labelled');
    kids(c, 'list-item').forEach(function (li) {
      var item = h('li');
      var l = kid(li, 'label');
      if (l) { var ls = h('span', { cls: 'li-label' }); self.inline(l, ls); add(item, ls); }
      var body = h('div', { cls: 'li-body' });
      kids(li).forEach(function (k) { if (k.localName !== 'label') self.block(k, body, 3); });
      add(item, body);
      add(el, item);
    });
    void lab;
    return wrap;
  };

  Renderer.prototype.dispFormula = function (c) {
    var el = h('div', { cls: 'disp-formula', id: c.getAttribute('id') });
    var body = h('div', { cls: 'f-body' });
    var self = this, any = false;
    kids(c).forEach(function (k) {
      if (k.localName === 'label') return;
      any = true;
      if (k.localName === 'math') add(body, self.math(k, true));
      else if (k.localName === 'alternatives') add(body, self.alternatives(k));
      else if (k.localName === 'graphic') add(body, self.graphic(k, 'f-graphic'));
      else if (k.localName === 'tex-math') add(body, h('code', { cls: 'tex', text: k.textContent }));
      else { var s = h('span'); self.inline(k, s); add(body, s); }
    });
    if (!any) { var s = h('span'); this.inline(c, s, { skip: { label: 1 } }); add(body, s); }
    add(el, body);
    var lab = kid(c, 'label');
    add(el, h('div', { cls: 'f-label', text: lab ? text(lab) : '' }));
    return el;
  };

  Renderer.prototype.alternatives = function (c) {
    var pick = kid(c, 'math') || kid(c, 'graphic') || kid(c, 'tex-math') || c.firstElementChild;
    if (!pick) return null;
    if (pick.localName === 'math') return this.math(pick, true);
    if (pick.localName === 'graphic') return this.graphic(pick, 'f-graphic');
    return h('code', { cls: 'tex', text: pick.textContent });
  };

  Renderer.prototype.math = function (m, block) {
    var out;
    try { out = MathConvert.convert(m); } catch (e) { out = h('span', { cls: 'bad', text: '[equation could not be shown: ' + e.message + ']' }); }
    if (block && out.setAttribute && !m.getAttribute('display')) out.setAttribute('display', 'block');
    return out;
  };

  Renderer.prototype.graphic = function (g, cls) {
    var src = href(g);
    var url = this.opts.imageUrl ? this.opts.imageUrl(src) : src;
    var missing = function () { return h('div', { cls: 'img-missing ' + (cls || '') }, h('div', { text: 'Image not found' }), h('code', { text: src || '(no xlink:href)' })); };
    if (!url) return missing();
    var img = h('img', { cls: cls || '', alt: src, 'data-src': src, src: url, loading: 'lazy' });
    img.addEventListener('error', function () { if (img.parentNode) img.parentNode.replaceChild(missing(), img); });
    return img;
  };

  // ---------- floats ----------
  Renderer.prototype.placeFloatsCitedIn = function (p, out) {
    var self = this;
    var xs = p.getElementsByTagName('xref');
    for (var i = 0; i < xs.length; i++) {
      (xs[i].getAttribute('rid') || '').split(/\s+/).forEach(function (rid) {
        var id = self.floats[rid] ? rid : self.floatOwner[rid];
        if (!id || self.placed[id]) return;
        self.placed[id] = true;
        add(out, self.float(self.floats[id]));
      });
    }
  };

  Renderer.prototype.caption = function (f, kind) {
    var cap = h('div', { cls: 'caption' });
    var lab = kid(f, 'label'), c = kid(f, 'caption');
    if (lab) {
      var lt = text(lab);
      add(cap, h('b', { text: lt + (/[.:]$/.test(lt) ? ' ' : '. ') }));
    }
    if (c) {
      var t = kid(c, 'title');
      if (t) { var b = h('b'); this.inline(t, b); add(cap, b, ' '); }
      var ps = kids(c, 'p');
      ps.forEach(function (p, i) { if (i) add(cap, h('br')); this.inline(p, cap); }, this);
    }
    void kind;
    return (lab || c) ? cap : null;
  };

  Renderer.prototype.float = function (f) {
    var self = this, id = f.getAttribute('id'), el;
    switch (f.localName) {
      case 'fig': {
        el = h('figure', { cls: 'fig', id: id });
        var gs = f.getElementsByTagName('graphic');
        var imgs = h('div', { cls: 'fig-imgs' });
        Array.prototype.forEach.call(gs, function (g) { add(imgs, self.graphic(g, 'fig-img')); });
        if (!gs.length) kids(f).forEach(function (k) { if (!/^(label|caption|object-id|attrib|permissions)$/.test(k.localName)) self.block(k, imgs, 3); });
        add(el, imgs, this.caption(f, 'fig'));
        kids(f, 'attrib').forEach(function (a) { var d = h('div', { cls: 'attrib' }); self.inline(a, d); add(el, d); });
        this.figures.push({ id: id, label: text(kid(f, 'label')), src: gs.length ? href(gs[0]) : '' });
        return el;
      }
      case 'fig-group':
        el = h('div', { cls: 'fig-group', id: id });
        add(el, this.caption(f, 'fig'));
        kids(f, 'fig').forEach(function (k) { add(el, self.float(k)); });
        return el;
      case 'table-wrap': {
        el = h('div', { cls: 'table-wrap', id: id });
        add(el, this.caption(f, 'table'));
        var scroll = h('div', { cls: 'tbl-scroll' });
        kids(f).forEach(function (k) {
          if (k.localName === 'table') add(scroll, self.table(k));
          else if (k.localName === 'alternatives') add(scroll, kid(k, 'table') ? self.table(kid(k, 'table')) : self.alternatives(k));
          else if (k.localName === 'graphic') add(scroll, self.graphic(k, 'tbl-img'));
        });
        add(el, scroll);
        var foot = kid(f, 'table-wrap-foot');
        if (foot) {
          var fd = h('div', { cls: 'table-foot' });
          kids(foot).forEach(function (k) {
            if (k.localName === 'fn-group' || k.localName === 'fn') {
              (k.localName === 'fn' ? [k] : kids(k, 'fn')).forEach(function (fn) { add(fd, self.footnote(fn)); });
            } else { var d = h('div', { cls: 'p' }); self.inline(k, d); add(fd, d); }
          });
          add(el, fd);
        }
        return el;
      }
      case 'table-wrap-group':
        el = h('div', { cls: 'table-group', id: id });
        add(el, this.caption(f, 'table'));
        kids(f, 'table-wrap').forEach(function (k) { add(el, self.float(k)); });
        return el;
      case 'boxed-text':
        el = h('div', { cls: 'boxed', id: id });
        add(el, this.caption(f, 'box'));
        kids(f).forEach(function (k) { if (!/^(label|caption)$/.test(k.localName)) self.block(k, el, 3); });
        return el;
      case 'supplementary-material':
        return this.supp(f);
    }
    return null;
  };

  var CELL_STYLE = /^(border(-(top|bottom|left|right))?(-(style|width|color))?|text-align|vertical-align|background(-color)?|padding(-(top|bottom|left|right))?|white-space|width)$/;

  Renderer.prototype.table = function (t, cls) {
    var self = this;
    var table = h('table', { cls: cls === 'array' ? 'array' : 'tbl', id: t.getAttribute('id') });
    function cell(c, tag) {
      var td = h(tag);
      ['colspan', 'rowspan'].forEach(function (a) { if (c.getAttribute(a)) td.setAttribute(a, c.getAttribute(a)); });
      var align = c.getAttribute('align'), valign = c.getAttribute('valign');
      if (align) td.style.textAlign = align === 'char' ? 'right' : align;
      if (valign) td.style.verticalAlign = valign;
      var st = c.getAttribute('style');
      if (st) st.split(';').forEach(function (d) {
        var i = d.indexOf(':'); if (i < 0) return;
        var prop = d.slice(0, i).trim().toLowerCase(), val = d.slice(i + 1).trim();
        if (CELL_STYLE.test(prop) && !/url|expression|[<>]/i.test(val)) {
          td.style.setProperty(prop, val.replace(/\bthin\b/, '1px'));
          if (/^border/.test(prop) && !td.style.getPropertyValue(prop)) td.style.setProperty(prop, '1px solid');
        }
      });
      kids(c).length || c.textContent.trim() ? kids(c).some(function (k) { return /^(p|list|disp-formula)$/.test(k.localName); })
        ? kids(c).forEach(function (k) { self.block(k, td, 4); }) : self.inline(c, td) : null;
      return td;
    }
    function rows(parent, into) {
      kids(parent, 'tr').forEach(function (tr) {
        var r = h('tr');
        kids(tr).forEach(function (c) { if (c.localName === 'td' || c.localName === 'th') add(r, cell(c, c.localName)); });
        add(into, r);
      });
    }
    kids(t, 'colgroup').concat(kids(t, 'col')).forEach(function () { /* widths are left to the browser */ });
    var thead = kid(t, 'thead'); if (thead) { var th = h('thead'); rows(thead, th); add(table, th); }
    var bodies = kids(t, 'tbody');
    if (bodies.length) bodies.forEach(function (b) { var tb = h('tbody'); rows(b, tb); add(table, tb); });
    else { var tb = h('tbody'); rows(t, tb); add(table, tb); }
    var tfoot = kid(t, 'tfoot'); if (tfoot) { var tf = h('tfoot'); rows(tfoot, tf); add(table, tf); }
    return table;
  };

  Renderer.prototype.supp = function (s) {
    var el = h('div', { cls: 'supp', id: s.getAttribute('id') });
    var file = href(s);
    var cap = this.caption(s, 'supp');
    if (cap) add(el, cap);
    else if (s.textContent.trim()) { var d = h('div', { cls: 'p' }); this.inline(s, d); add(el, d); }
    add(el, h('div', { cls: 'supp-file' }, h('span', { cls: 'file-ico', text: '⬇' }), h('code', { text: file || '(no file name)' })));
    return el;
  };

  Renderer.prototype.footnote = function (f) {
    var el = h('div', { cls: 'fn', id: f.getAttribute('id') });
    var lab = kid(f, 'label');
    if (lab) add(el, h('sup', { text: text(lab) }), ' ');
    var self = this;
    kids(f).forEach(function (k) { if (k.localName !== 'label') self.inline(k, el); });
    return el;
  };

  // ---------- back matter ----------
  Renderer.prototype.backMatter = function () {
    var self = this, out = [];
    var funding = this.fundingSection();
    var fundingPlaced = !funding;
    var before = /^(Institutional Review Board|Informed Consent|Data Availability|Acknowledg|Conflicts? of Interest|Abbreviations|References|Appendix)/i;
    function placeFunding(c) {
      if (fundingPlaced) return;
      var t = text(kid(c, 'title'));
      if (c.localName === 'ref-list' || c.localName === 'glossary' || c.localName === 'ack' || before.test(t) || (c.localName === 'app-group' && !/Supplementary/i.test(text(c.getElementsByTagName('title')[0])))) {
        out.push(funding); fundingPlaced = true;
        self.nav.push({ id: 'funding', title: 'Funding', back: true });
      }
    }
    kids(this.back).forEach(function (c) {
      if (c.localName === 'sec' && c.getAttribute('sec-type') === 'display-objects') return;
      if (c.localName === 'fn-group') return; // publisher's note, last
      placeFunding(c);
      if (c.localName === 'app-group') { kids(c).forEach(function (a) { var e = self.backSection(a, 1); if (e) out.push(e); }); return; }
      if (c.localName === 'sec') { out.push(self.section(c, 1, true)); return; }
      var e = self.backSection(c, 1);
      if (e) out.push(e);
    });
    if (!fundingPlaced) { out.push(funding); this.nav.push({ id: 'funding', title: 'Funding', back: true }); }
    kids(this.back, 'fn-group').forEach(function (g) {
      var d = h('div', { cls: 'pub-note' });
      kids(g, 'fn').forEach(function (f) { add(d, self.footnote(f)); });
      out.push(d);
    });
    // Copyright / licence
    var perm = kid(this.meta, 'permissions');
    if (perm) {
      var lic = h('div', { cls: 'license' });
      var cs = kid(perm, 'copyright-statement'); if (cs) add(lic, text(cs) + ' ');
      kids(perm, 'license').forEach(function (l) { kids(l, 'license-p').forEach(function (p) { self.inline(p, lic); }); });
      out.push(lic);
    }
    return h('div', { cls: 'art-back' }, out);
  };

  Renderer.prototype.fundingSection = function () {
    var fg = kid(this.meta, 'funding-group');
    if (!fg) return null;
    var st = kid(fg, 'funding-statement');
    var sec = h('section', { cls: 'sec back-sec', id: 'funding' }, h('h2', { cls: 'sec-title', text: 'Funding' }));
    var p = h('div', { cls: 'p' });
    if (st) this.inline(st, p);
    else p.textContent = kids(fg, 'award-group').map(function (a) { return text(a); }).join('; ');
    add(sec, p);
    return sec;
  };

  Renderer.prototype.backSection = function (c, level) {
    var self = this, name = c.localName;
    if (name === 'ref-list') return this.refList(c);
    if (name === 'app-group') { var g = h('div'); kids(c).forEach(function (a) { add(g, self.backSection(a, level)); }); return g; }
    var t = kid(c, 'title'), lab = kid(c, 'label');
    var title = (lab ? text(lab) + ' ' : '') + text(t);
    if (!title) title = { glossary: 'Abbreviations', ack: 'Acknowledgments', bio: 'Biography' }[name] || '';
    var id = c.getAttribute('id') || ('back-' + name + '-' + this.nav.length);
    var sec = h('section', { cls: 'sec back-sec ' + name, id: id });
    if (title) {
      var hn = h('h' + Math.min(level + 1, 6), { cls: 'sec-title' });
      if (lab) add(hn, text(lab) + ' ');
      if (t) this.inline(t, hn); else add(hn, title);
      add(sec, hn);
      if (level === 1) this.nav.push({ id: id, title: text(t) || title, back: true });
    }
    kids(c).forEach(function (k) { self.block(k, sec, level + 1); });
    return sec;
  };

  Renderer.prototype.refList = function (rl) {
    var self = this;
    var sec = h('section', { cls: 'sec refs', id: rl.getAttribute('id') || 'references' }, h('h2', { cls: 'sec-title', text: text(kid(rl, 'title')) || 'References' }));
    this.nav.push({ id: sec.id, title: 'References', back: true });
    var ol = h('ol', { cls: 'ref-list' });
    kids(rl, 'ref').forEach(function (r) {
      var li = h('li', { id: r.getAttribute('id') });
      var lab = kid(r, 'label');
      add(li, h('span', { cls: 'ref-num', text: lab ? text(lab).replace(/\.?$/, '.') : '' }));
      var body = h('span', { cls: 'ref-body' });
      kids(r).forEach(function (c) {
        if (c.localName === 'element-citation') self.citation(c, body);
        else if (c.localName === 'mixed-citation') self.inline(c, body);
        else if (c.localName === 'note') { add(body, ' '); self.inline(c, body); }
      });
      add(li, body);
      add(ol, li);
    });
    add(sec, ol);
    kids(rl, 'ref-list').forEach(function (sub) { add(sec, self.refList(sub)); });
    return sec;
  };

  /** One <element-citation>, written the way MDPI shows references (ACS-like). */
  Renderer.prototype.citation = function (c, out) {
    var self = this, type = (c.getAttribute('publication-type') || '').toLowerCase();
    var get = function (n) { return kid(c, n); };
    var all = function (n) { return kids(c, n); };
    function inl(node, wrap) {
      if (!node) return null;
      var e = h(wrap || 'span'); self.inline(node, e); return e;
    }
    function names(pg) {
      var parts = [];
      kids(pg).forEach(function (n) {
        if (n.localName === 'name' || n.localName === 'string-name') {
          var s = text(kid(n, 'surname')), g = text(kid(n, 'given-names')), suf = text(kid(n, 'suffix')), pre = text(kid(n, 'prefix'));
          parts.push(h('span', { cls: 'rn' }, [pre, s].filter(Boolean).join(' ') + (g ? ', ' + g : '') + (suf ? ', ' + suf : '')));
        } else if (n.localName === 'collab') parts.push(inl(n));
        else if (n.localName === 'etal') parts.push('et al.');
        else if (n.localName === 'anonymous') parts.push('Anonymous');
      });
      var span = h('span', { cls: 'r-names' });
      parts.forEach(function (p, i) { if (i) add(span, '; '); add(span, p); });
      return { el: span, n: parts.length };
    }
    // ". " after a part, or only " " when the part already ends with . ? or !
    function punct() { add(out, /[.?!]\s*$/.test(out.textContent) ? ' ' : '. '); }
    var authors = all('person-group').filter(function (g) { return (g.getAttribute('person-group-type') || 'author') === 'author'; });
    var editors = all('person-group').filter(function (g) { return g.getAttribute('person-group-type') === 'editor'; });
    authors.forEach(function (g) { add(out, names(g).el); });
    all('collab').forEach(function (cl) { add(out, inl(cl)); });
    if (authors.length || all('collab').length) punct();

    var title = get('article-title') || get('chapter-title') || get('part-title');
    var source = get('source'), year = get('year'), vol = get('volume'), issue = get('issue');
    var fp = get('fpage'), lp = get('lpage'), eloc = get('elocation-id'), pr = get('page-range');
    var pages = function () {
      if (pr) return text(pr);
      if (fp) return text(fp) + (lp ? '–' + text(lp) : '');
      return eloc ? text(eloc) : '';
    };
    var rest = [];
    if (type === 'journal' || (!type && source && vol)) {
      if (title) { add(out, inl(title)); punct(); }
      if (source) add(out, inl(source, 'em'), ' ');
      if (year) add(out, inl(year, 'b'));
      if (vol) { add(out, ', '); add(out, inl(vol, 'em')); }
      if (issue) add(out, '(' + text(issue) + ')');
      var pg = pages(); if (pg) add(out, ', ' + pg);
      add(out, '.');
    } else if (type === 'book' || type === 'thesis' || type === 'standard' || type === 'gov' || type === 'report') {
      var std = get('std');
      if (std) { add(out, inl(std)); punct(); }
      if (title && source) { add(out, inl(title)); punct(); add(out, 'In '); }
      else if (title) { add(out, inl(title, 'em')); }
      if (source) add(out, inl(source, 'em'));
      var ed = get('edition'); if (ed) add(out, ', ' + text(ed));
      editors.forEach(function (g) { var r = names(g); add(out, '; ', r.el, r.n > 1 ? ', Eds.' : ', Ed.'); });
      all('comment').forEach(function (cm) { add(out, '; ', inl(cm)); });
      var pub = get('publisher-name'), loc = get('publisher-loc');
      if (pub || loc || year) {
        add(out, '; ');
        if (pub) add(out, inl(pub));
        if (pub && loc) add(out, ': ');
        if (loc) add(out, inl(loc));
        if (year) add(out, (pub || loc ? ', ' : ''), inl(year));
      }
      if (vol) add(out, '; Volume ' + text(vol));
      var pg2 = pages(); if (pg2) add(out, (vol ? ', ' : '; ') + (fp && lp ? 'pp. ' : 'p. ') + pg2);
      add(out, '.');
      var dic = get('date-in-citation'); if (dic) add(out, ' ', inl(dic));
    } else if (type === 'confproc' || type === 'conference') {
      if (title) { add(out, inl(title)); punct(); }
      if (source) { add(out, 'In '); add(out, inl(source)); }
      var cn = get('conf-name'); if (cn) add(out, ', ', inl(cn));
      var cl = get('conf-loc'); if (cl) add(out, ', ', inl(cl));
      var cd = get('conf-date'); if (cd) add(out, ', ', inl(cd));
      var pub2 = get('publisher-name'), loc2 = get('publisher-loc');
      if (pub2) { add(out, '; ', inl(pub2)); if (loc2) add(out, ': ', inl(loc2)); if (year) add(out, ', ', inl(year)); }
      if (vol) add(out, '; Volume ' + text(vol));
      var pg3 = pages(); if (pg3) add(out, (vol ? ', ' : '; ') + (fp && lp ? 'pp. ' : 'p. ') + pg3);
      add(out, '.');
    } else {
      // web, patent, other, and anything unknown: the parts in XML order
      kids(c).forEach(function (k) {
        var n = k.localName;
        if (n === 'person-group' || n === 'collab' || n === 'pub-id') return;
        if (n === 'source') add(out, inl(k, 'em'));
        else if (n === 'year' && type !== 'web') add(out, inl(k, 'b'));
        else if (n === 'volume') add(out, inl(k, 'em'));
        else add(out, inl(k));
        add(out, ' ');
      });
      if (!/[.)]\s*$/.test(out.textContent)) add(out, '.');
      rest = null;
    }
    if (rest) {
      if (type !== 'book' && type !== 'thesis' && type !== 'standard' && type !== 'gov' && type !== 'report') {
        all('comment').forEach(function (cm) { add(out, ' ', inl(cm)); });
        var dic2 = get('date-in-citation'); if (dic2) add(out, ' ', inl(dic2));
      }
    }
    all('pub-id').forEach(function (p) {
      var t = (p.getAttribute('pub-id-type') || '').toLowerCase();
      var label = { doi: 'CrossRef', pmid: 'PubMed', pmcid: 'PMC', arxiv: 'arXiv' }[t] || t || 'ID';
      add(out, ' ', h('span', { cls: 'ref-chip', title: (t || 'id') + ': ' + text(p), text: '[' + label + ']' }));
      if (t === 'doi') add(out, h('span', { cls: 'doi', text: ' ' + text(p) }));
    });
  };

  // ---------- inline content ----------
  /** Writes the inline content of node into out. opts.skip = {localName: 1} to leave out. */
  Renderer.prototype.inline = function (node, out, opts) {
    if (!node) return;
    var self = this, skip = (opts && opts.skip) || {};
    for (var c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 || c.nodeType === 4) { add(out, c.nodeValue.replace(/[\t\r\n]+\s*/g, ' ')); continue; }
      if (c.nodeType !== 1 || skip[c.localName]) continue;
      var e = this.inlineEl(c, opts);
      if (e) add(out, e);
    }
    // collapse layout whitespace at the edges
    if (out.firstChild && out.firstChild.nodeType === 3 && !(opts && opts.keepEdges)) out.firstChild.nodeValue = out.firstChild.nodeValue.replace(/^\s+/, '');
    void self;
  };

  var SIMPLE = { italic: 'i', bold: 'b', sup: 'sup', sub: 'sub', underline: 'u', strike: 's', sc: 'span.sc', monospace: 'span.mono', overline: 'span.ov',
    roman: 'span.roman', 'sans-serif': 'span.sans', 'named-content': 'span', 'styled-content': 'span', 'institution': 'span', 'institution-wrap': 'span',
    'funding-source': 'span', 'award-id': 'span', 'award-group': 'span', 'funding-statement': 'span', abbrev: 'span', 'chem-struct': 'span', 'inline-supplementary-material': 'span',
    highlight: 'mark', 'kwd': 'span', 'license-p': 'span', 'string-name': 'span', 'given-names': 'span', surname: 'span', 'year': 'span', 'source': 'span',
    'article-title': 'span', 'publisher-name': 'span', 'publisher-loc': 'span', 'comment': 'span', 'date-in-citation': 'span', 'conf-loc': 'span', 'conf-date': 'span',
    'conf-name': 'span', 'volume': 'span', 'issue': 'span', 'fpage': 'span', 'lpage': 'span', 'edition': 'span', 'std': 'span', 'collab': 'span', 'attrib': 'span',
    'term': 'span', 'def': 'span', 'label': 'span', 'title': 'span', 'caption': 'span', 'speaker': 'b', 'verse-line': 'span', 'product': 'span', 'price': 'span',
    'size': 'span', 'patent': 'span', 'gov': 'span', 'series': 'span', 'isbn': 'span', 'issn': 'span', 'supplement': 'span', 'issue-part': 'span', 'page-range': 'span',
    'role': 'span', 'prefix': 'span', 'suffix': 'span', 'anonymous': 'span', 'etal': 'span', 'data-title': 'span', 'version': 'span', 'part-title': 'span', 'chapter-title': 'span' };

  Renderer.prototype.inlineEl = function (c, opts) {
    var self = this, name = c.localName, e;
    if (SIMPLE[name]) {
      var spec = SIMPLE[name].split('.');
      e = h(spec[0], { cls: spec[1] || null });
      if (name === 'named-content' || name === 'styled-content') {
        var ct = c.getAttribute('content-type'); if (ct) e.setAttribute('data-type', ct);
        var st = c.getAttribute('style'); if (st && /^[\w\s:;#.,%()-]+$/.test(st)) e.setAttribute('style', st);
      }
      if (name === 'sc') { // small caps
        this.inline(c, e, { keepEdges: true }); return e;
      }
      this.inline(c, e, { keepEdges: true, skip: opts && opts.skip });
      return e;
    }
    switch (name) {
      case 'break': return h('br');
      case 'xref': return this.xref(c);
      case 'ext-link': case 'uri': {
        var url = href(c) || text(c);
        e = h('a', { cls: 'ext', href: url, title: url, 'data-external': '1' });
        if (c.childNodes.length) this.inline(c, e, { keepEdges: true }); else e.textContent = url;
        return e;
      }
      case 'email': return h('a', { cls: 'ext', title: 'e-mail', text: text(c) });
      case 'inline-formula': {
        e = h('span', { cls: 'inline-formula' });
        var m = kid(c, 'math') || path(c, 'alternatives', 'math');
        if (m) add(e, this.math(m, false));
        else { var g = kid(c, 'inline-graphic') || kid(c, 'graphic'); if (g) add(e, this.graphic(g, 'inline-img')); else this.inline(c, e, { keepEdges: true }); }
        return e;
      }
      case 'math': return this.math(c, false);
      case 'inline-graphic': return this.graphic(c, 'inline-img');
      case 'fn': return this.footnote(c);
      case 'institution-id': return null;
      case 'p': // a <p> where inline content is expected (fn, caption, ...)
        e = h('span', { cls: 'p-inline' }); this.inline(c, e); return e;
      case 'list': case 'disp-formula': case 'disp-quote': case 'statement': case 'def-list': case 'array': case 'table': case 'preformat':
      case 'boxed-text': case 'fig': case 'table-wrap': case 'fig-group': case 'table-wrap-group': case 'speech': case 'verse-group':
      case 'supplementary-material': case 'graphic': case 'alternatives': case 'disp-formula-group':
        // Blocks inside a paragraph (lists, display formulas, ...) are drawn as blocks.
        if (/^(fig|table-wrap|fig-group|table-wrap-group|boxed-text)$/.test(name)) {
          if (c.getAttribute('id')) this.placed[c.getAttribute('id')] = true;
          return this.float(c);
        }
        return this.blockEl(c, 3);
      default:
        e = h('span', { cls: 'unknown', title: '<' + c.nodeName + '>' });
        this.inline(c, e, { keepEdges: true });
        void self;
        return e;
    }
  };

  Renderer.prototype.xref = function (x) {
    var rid = (x.getAttribute('rid') || '').split(/\s+/).filter(Boolean);
    var type = x.getAttribute('ref-type') || '';
    var a = h('a', { cls: 'xref xref-' + type, href: rid.length ? '#' + rid[0] : null, 'data-rid': rid.join(' ') });
    this.inline(x, a, { keepEdges: true });
    if (type === 'bibr' && rid.length && this.refText[rid[0]]) a.title = this.refText[rid[0]];
    return a;
  };

  /** Marks xrefs whose rid points at nothing. */
  Renderer.prototype.checkXrefs = function (root) {
    var self = this;
    Array.prototype.forEach.call(root.querySelectorAll('a.xref'), function (a) {
      var rids = (a.getAttribute('data-rid') || '').split(/\s+/).filter(Boolean);
      var bad = rids.filter(function (r) { return !self.ids[r]; });
      if (!rids.length || bad.length) {
        a.classList.add('broken');
        a.title = rids.length ? 'No element with id="' + bad.join(' ') + '"' : 'xref has no rid';
        self.notes.push({ kind: 'error', text: 'Broken link "' + a.textContent.trim() + '": ' + a.title });
      }
    });
  };

  // ---------- left: section list ----------
  Renderer.prototype.navList = function () {
    var ul = h('ul', { cls: 'nav' });
    var seen = {};
    this.nav.forEach(function (n) {
      if (!n.id || seen[n.id]) return;
      seen[n.id] = 1;
      add(ul, h('li', { cls: n.back ? 'back' : '' }, h('a', { href: '#' + n.id, 'data-target': n.id, text: n.title })));
    });
    return ul;
  };

  // ---------- right: editor, history, figures ----------
  Renderer.prototype.sidebar = function () {
    var self = this, m = this.meta, out = [];
    var editors = [];
    kids(m, 'contrib-group').forEach(function (g) {
      kids(g, 'contrib').forEach(function (c) { if (c.getAttribute('contrib-type') === 'editor') editors.push(c); });
    });
    if (editors.length) {
      var roles = {};
      editors.forEach(function (c) { var r = text(kid(c, 'role')) || 'Academic Editor'; (roles[r] = roles[r] || []).push(c); });
      Object.keys(roles).forEach(function (r) {
        var box = h('div', { cls: 'side-box' }, h('h3', { text: r + (roles[r].length > 1 && !/s$/.test(r) ? 's' : '') }));
        roles[r].forEach(function (c) {
          add(box, h('div', { cls: 'editor' }, h('span', { cls: 'avatar', text: '' }), h('span', { cls: 'u', text: self.personName(kid(c, 'name')) || text(kid(c, 'collab')) })));
        });
        out.push(box);
      });
    }
    var hist = kid(m, 'history');
    var rows = [];
    var label = { received: 'Received', 'rev-recd': 'Revised', revised: 'Revised', accepted: 'Accepted', corrected: 'Corrected', retracted: 'Retracted' };
    kids(hist, 'date').forEach(function (d) { rows.push([label[d.getAttribute('date-type')] || d.getAttribute('date-type') || 'Date', date(d)]); });
    kids(m, 'pub-date').forEach(function (d) {
      var t = d.getAttribute('pub-type') || d.getAttribute('date-type') || '';
      if (/epub|^pub$/.test(t)) rows.push(['Published', date(d)]);
    });
    if (rows.length) {
      var hb = h('div', { cls: 'side-box' }, h('h3', { text: 'Publication History' }));
      rows.forEach(function (r) { add(hb, h('div', { cls: 'hist' }, h('span', { text: r[0] + ':' }), h('b', { text: r[1] }))); });
      out.push(hb);
    }
    if (this.figures.length) {
      var fb = h('div', { cls: 'side-box' }, h('h3', { text: 'Article Figures (' + this.figures.length + ')' }));
      var grid = h('div', { cls: 'thumbs' });
      this.figures.forEach(function (f) {
        var a = h('a', { href: '#' + f.id, cls: 'thumb', title: f.label });
        var turl = f.src && (self.opts.imageUrl ? self.opts.imageUrl(f.src) : f.src);
        if (turl) {
          var img = h('img', { src: turl, alt: f.label, loading: 'lazy' });
          img.addEventListener('error', function () { img.replaceWith(h('span', { cls: 'thumb-missing', text: f.label || '?' })); });
          add(a, img);
        } else add(a, h('span', { cls: 'thumb-missing', text: f.label || '?' }));
        add(grid, a);
      });
      add(fb, grid);
      out.push(fb);
    }
    var counts = h('div', { cls: 'side-box counts' }, h('h3', { text: 'In this XML' }));
    var n = function (t) { return self.doc.getElementsByTagName(t).length; };
    [['Sections', n('sec') - this.displaySecs.length], ['Figures', n('fig')], ['Tables', n('table-wrap')], ['Equations', n('disp-formula')], ['References', n('ref')]].forEach(function (r) {
      add(counts, h('div', { cls: 'hist' }, h('span', { text: r[0] }), h('b', { text: String(r[1]) })));
    });
    out.push(counts);
    return out;
  };

  function render(xmlText, opts) {
    var p = parse(xmlText);
    if (p.error) return { error: p.error, line: p.line, column: p.column };
    var r = new Renderer(p.doc, opts);
    return r.run();
  }

  return { render: render, parse: parse };
})();
