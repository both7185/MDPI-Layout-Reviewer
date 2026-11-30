// Copies JATS MathML (mml: elements) into the page as real MathML, and fills in what the
// browser's MathML (MathML Core, Chromium/WebView2) does not do by itself:
//  - <mfenced> is not supported: it becomes <mrow> with <mo> fences and separators;
//  - mathvariant other than "normal" is ignored on <mi>/<mn>/<mo>: the letters are changed to
//    the Unicode mathematical letters (bold, script, sans-serif, ...) so they look as the XML says;
//  - columnalign on <mtable>/<mtr>/<mtd> is ignored: it becomes text-align on each cell;
//  - <menclose> is not supported: it becomes <mrow> with CSS borders.
/* exported MathConvert */
var MathConvert = (function () {
  'use strict';
  var MML = 'http://www.w3.org/1998/Math/MathML';

  // Unicode Mathematical Alphanumeric Symbols: [capital A, small a, digit 0, capital Alpha, small alpha]
  var START = {
    'bold': [0x1D400, 0x1D41A, 0x1D7CE, 0x1D6A8, 0x1D6C2],
    'italic': [0x1D434, 0x1D44E, 0, 0x1D6E2, 0x1D6FC],
    'bold-italic': [0x1D468, 0x1D482, 0x1D7CE, 0x1D71C, 0x1D736],
    'script': [0x1D49C, 0x1D4B6, 0, 0, 0],
    'bold-script': [0x1D4D0, 0x1D4EA, 0x1D7CE, 0x1D6A8, 0x1D6C2],
    'fraktur': [0x1D504, 0x1D51E, 0, 0, 0],
    'bold-fraktur': [0x1D56C, 0x1D586, 0x1D7CE, 0x1D6A8, 0x1D6C2],
    'double-struck': [0x1D538, 0x1D552, 0x1D7D8, 0, 0],
    'sans-serif': [0x1D5A0, 0x1D5BA, 0x1D7E2, 0, 0],
    'bold-sans-serif': [0x1D5D4, 0x1D5EE, 0x1D7EC, 0x1D756, 0x1D770],
    'sans-serif-italic': [0x1D608, 0x1D622, 0x1D7E2, 0, 0],
    'sans-serif-bold-italic': [0x1D63C, 0x1D656, 0x1D7EC, 0x1D790, 0x1D7AA],
    'monospace': [0x1D670, 0x1D68A, 0x1D7F6, 0, 0]
  };
  // Letters that sit in the older Letterlike Symbols block instead of the gap in the table.
  var HOLES = {
    'italic': { h: 0x210E },
    'script': { B: 0x212C, E: 0x2130, F: 0x2131, H: 0x210B, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211B, e: 0x212F, g: 0x210A, o: 0x2134 },
    'fraktur': { C: 0x212D, H: 0x210C, I: 0x2111, R: 0x211C, Z: 0x2128 },
    'double-struck': { C: 0x2102, H: 0x210D, N: 0x2115, P: 0x2119, Q: 0x211A, R: 0x211D, Z: 0x2124 }
  };
  // CSS used for characters that have no mathematical letter in that style (e.g. sans-serif Greek).
  var CSS = {
    'bold': 'font-weight:bold', 'italic': 'font-style:italic', 'bold-italic': 'font-weight:bold;font-style:italic',
    'sans-serif': 'font-family:"Segoe UI",Arial,sans-serif', 'bold-sans-serif': 'font-family:"Segoe UI",Arial,sans-serif;font-weight:bold',
    'sans-serif-italic': 'font-family:"Segoe UI",Arial,sans-serif;font-style:italic',
    'sans-serif-bold-italic': 'font-family:"Segoe UI",Arial,sans-serif;font-weight:bold;font-style:italic',
    'monospace': 'font-family:Consolas,monospace', 'script': 'font-family:"Segoe Script",cursive'
  };

  function mapChar(ch, variant) {
    var s = START[variant];
    if (!s) return null;
    var hole = HOLES[variant] && HOLES[variant][ch];
    if (hole) return String.fromCodePoint(hole);
    var c = ch.codePointAt(0);
    if (c >= 65 && c <= 90) return String.fromCodePoint(s[0] + c - 65);
    if (c >= 97 && c <= 122) return String.fromCodePoint(s[1] + c - 97);
    if (c >= 48 && c <= 57 && s[2]) return String.fromCodePoint(s[2] + c - 48);
    if (c >= 0x391 && c <= 0x3A9 && s[3]) return String.fromCodePoint(s[3] + c - 0x391);
    if (c >= 0x3B1 && c <= 0x3C9 && s[4]) return String.fromCodePoint(s[4] + c - 0x3B1);
    return null;
  }

  /** Returns {text, unmapped} where unmapped is true if some character had no styled form. */
  function mapText(text, variant) {
    var out = '', unmapped = false;
    for (var ch of text) {
      var m = mapChar(ch, variant);
      if (m) out += m; else { out += ch; if (/\S/.test(ch)) unmapped = true; }
    }
    return { text: out, unmapped: unmapped };
  }

  var TOKENS = { mi: 1, mn: 1, mo: 1, ms: 1, mtext: 1 };

  function el(name) { return document.createElementNS(MML, name); }

  // MathML 3 named spaces, which MathML Core no longer knows
  var NAMED = { veryverythinmathspace: 1, verythinmathspace: 2, thinmathspace: 3, mediummathspace: 4, thickmathspace: 5, verythickmathspace: 6, veryverythickmathspace: 7 };
  var LENGTHS = { width: 1, height: 1, depth: 1, lspace: 1, rspace: 1, voffset: 1, minsize: 1, maxsize: 1 };
  /** "2.em" -> "2em", "thickmathspace" -> "0.2778em", "1em" unchanged. */
  function length(v) {
    var t = v.trim();
    var neg = /^negative/.test(t), n = NAMED[t.replace(/^negative/, '')];
    if (n) return (neg ? '-' : '') + (n / 18).toFixed(4) + 'em';
    return t.replace(/^([+-]?\d+)\.(?=[a-z%]|$)/i, '$1').replace(/^([+-]?)\.(\d)/, '$10.$2');
  }

  function copyAttrs(src, dst, skip) {
    for (var i = 0; i < src.attributes.length; i++) {
      var a = src.attributes[i];
      if (a.name.indexOf('xmlns') === 0 || (skip && skip[a.localName])) continue;
      var v = LENGTHS[a.localName] ? length(a.value) : a.value;
      try { dst.setAttribute(a.localName, v); } catch (e) { /* bad attribute name */ }
    }
  }

  function fence(ch) { var o = el('mo'); o.setAttribute('fence', 'true'); o.textContent = ch; return o; }

  function splitList(v) { return (v || '').trim().split(/\s+/).filter(Boolean); }

  /** Converts one MathML node (from the XML) into a page node. variant = inherited mathvariant. */
  function convert(node, variant) {
    if (node.nodeType === 3) return document.createTextNode(node.nodeValue);
    if (node.nodeType !== 1) return null;
    var name = node.localName;
    var mv = node.getAttribute('mathvariant');

    if (name === 'mfenced') {
      var row = el('mrow');
      var open = node.hasAttribute('open') ? node.getAttribute('open') : '(';
      var close = node.hasAttribute('close') ? node.getAttribute('close') : ')';
      var seps = node.hasAttribute('separators') ? node.getAttribute('separators').replace(/\s+/g, '') : ',';
      if (open) row.appendChild(fence(open));
      var kids = Array.prototype.filter.call(node.childNodes, function (n) { return n.nodeType === 1; });
      var inner = kids.length > 1 ? el('mrow') : row;
      kids.forEach(function (k, i) {
        if (i > 0 && seps) {
          var s = el('mo'); s.setAttribute('separator', 'true');
          s.textContent = seps[Math.min(i - 1, seps.length - 1)];
          inner.appendChild(s);
        }
        var c = convert(k, variant); if (c) inner.appendChild(c);
      });
      if (inner !== row) row.appendChild(inner);
      if (close) row.appendChild(fence(close));
      return row;
    }

    if (name === 'menclose') {
      var r = el('mrow');
      var css = { box: 'border:1px solid', roundedbox: 'border:1px solid;border-radius:4px', circle: 'border:1px solid;border-radius:50%',
        top: 'border-top:1px solid', bottom: 'border-bottom:1px solid', left: 'border-left:1px solid', right: 'border-right:1px solid',
        updiagonalstrike: 'text-decoration:line-through', horizontalstrike: 'text-decoration:line-through', actuarial: 'border-top:1px solid;border-right:1px solid' };
      var style = splitList(node.getAttribute('notation') || 'longdiv').map(function (n) { return css[n] || ''; }).filter(Boolean).join(';');
      r.setAttribute('style', style + ';padding:0 2px');
      appendKids(node, r, variant);
      return r;
    }

    var out = el(name);
    copyAttrs(node, out, { mathvariant: 1, columnalign: 1, rowalign: 1, columnspacing: 1, columnlines: 1, rowlines: 1, href: 1 });

    if (TOKENS[name]) {
      var v = mv || variant;
      var text = node.textContent;
      if (!v || v === 'normal') {
        if (v === 'normal' && name === 'mi') out.setAttribute('mathvariant', 'normal');
        out.textContent = text;
      } else if (v === 'italic' && name === 'mi' && [...text].length === 1) {
        out.textContent = text; // a single-letter <mi> is italic already
      } else if (name === 'mtext' || name === 'ms') {
        out.textContent = text;
        if (CSS[v]) out.setAttribute('style', CSS[v]);
      } else {
        var m = mapText(text, v);
        out.textContent = m.text;
        if (name === 'mi') out.setAttribute('mathvariant', 'normal');
        if (m.unmapped && CSS[v]) out.setAttribute('style', CSS[v]);
      }
      out.setAttribute('data-mv', mv || '');
      return out;
    }

    if (name === 'mstyle' && mv) variant = mv;
    if (name === 'math' && mv) variant = mv;
    appendKids(node, out, variant);

    if (name === 'mtable') alignTable(node, out);
    return out;
  }

  function appendKids(src, dst, variant) {
    for (var c = src.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 && !/\S/.test(c.nodeValue)) continue; // layout whitespace
      var k = convert(c, variant);
      if (k) dst.appendChild(k);
    }
  }

  function alignTable(src, dst) {
    var tAlign = splitList(src.getAttribute('columnalign'));
    var spacing = splitList(src.getAttribute('columnspacing'));
    var srcRows = Array.prototype.filter.call(src.children, function (n) { return /^m(labeled)?tr$/.test(n.localName); });
    var dstRows = Array.prototype.filter.call(dst.children, function (n) { return /^m(labeled)?tr$/.test(n.localName); });
    srcRows.forEach(function (sr, ri) {
      var rAlign = splitList(sr.getAttribute('columnalign'));
      var sCells = Array.prototype.filter.call(sr.children, function (n) { return n.localName === 'mtd'; });
      var dCells = dstRows[ri] ? Array.prototype.filter.call(dstRows[ri].children, function (n) { return n.localName === 'mtd'; }) : [];
      sCells.forEach(function (sc, ci) {
        var a = sc.getAttribute('columnalign') || rAlign[Math.min(ci, rAlign.length - 1)] || tAlign[Math.min(ci, tAlign.length - 1)];
        var style = [];
        if (a && a !== 'center' && dCells[ci]) style.push('text-align:' + a);
        var sp = spacing.length ? spacing[Math.min(ci, spacing.length - 1)] : null;
        if (sp && ci > 0) style.push('padding-left:' + sp);
        if (style.length && dCells[ci]) dCells[ci].setAttribute('style', style.join(';'));
      });
    });
  }

  return { convert: convert, mapText: mapText };
})();
