// Find in the article (Ctrl+F): highlights every match, Enter / Shift+Enter (or F3 / Shift+F3)
// go to the next / previous one. Matches may run across formatting (italic, links, equations).
// Uses the CSS Custom Highlight API, so the article's DOM is never changed. Stays open, and
// searches again, when the preview is redrawn after a save.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var box = $('find'), input = $('find-input'), count = $('find-count'), caseBtn = $('find-case');
  var hasHighlights = !!(window.CSS && CSS.highlights && window.Highlight);
  var MAX = 5000;
  var ranges = [], current = -1, matchCase = false, timer = null;

  function open() {
    box.hidden = false;
    var sel = String(window.getSelection() || '').trim();
    if (sel && sel.length < 200 && sel.indexOf('\n') < 0) input.value = sel;
    input.focus();
    input.select();
    run(false);
  }

  function close() {
    box.hidden = true;
    clear();
    count.textContent = '';
  }

  function clear() {
    ranges = []; current = -1;
    if (hasHighlights) { CSS.highlights.delete('find'); CSS.highlights.delete('find-current'); }
  }

  /** Text nodes of the article (and the side column) in reading order, with their offsets in one string. */
  function collect() {
    var roots = [$('top'), $('main'), $('side')].filter(Boolean);
    var nodes = [], text = '';
    roots.forEach(function (root) {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: function (n) {
          var p = n.parentNode;
          if (!n.nodeValue || !p) return NodeFilter.FILTER_REJECT;
          if (p.closest && p.closest('annotation, annotation-xml, script, style')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      var prevBlock = null;
      for (var n = w.nextNode(); n; n = w.nextNode()) {
        // a space between blocks, so the end of one paragraph does not run into the next
        var block = n.parentNode.closest('div, p, li, td, th, h1, h2, h3, h4, h5, h6, figure, section, dd, dt');
        if (prevBlock && block !== prevBlock && text && !/\s$/.test(text)) text += '\n';
        prevBlock = block;
        nodes.push({ node: n, start: text.length });
        text += n.nodeValue;
      }
      text += '\n';
    });
    return { nodes: nodes, text: text };
  }

  function locate(nodes, pos, isEnd) {
    // last node whose start <= pos (for an end position, a node that starts exactly at pos belongs to the next match)
    var lo = 0, hi = nodes.length - 1;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (nodes[mid].start < pos || (!isEnd && nodes[mid].start === pos)) lo = mid; else hi = mid - 1;
    }
    var n = nodes[lo];
    return { node: n.node, offset: Math.min(pos - n.start, n.node.nodeValue.length) };
  }

  function norm(s) { return s.replace(/ /g, ' '); }

  /** Searches again. keepPlace: stay on the same match number (after a redraw). */
  function run(keepPlace) {
    var q = norm(input.value);
    var keep = keepPlace ? current : -1;
    clear();
    if (!q) { count.textContent = ''; box.classList.remove('none'); return; }
    var c = collect();
    var hay = norm(c.text), needle = q;
    if (!matchCase) { hay = hay.toLowerCase(); needle = q.toLowerCase(); }
    for (var i = hay.indexOf(needle); i >= 0 && ranges.length < MAX; i = hay.indexOf(needle, i + needle.length)) {
      var a = locate(c.nodes, i, false), b = locate(c.nodes, i + needle.length, true);
      var r = document.createRange();
      try { r.setStart(a.node, a.offset); r.setEnd(b.node, b.offset); ranges.push(r); } catch (e) { /* skip */ }
    }
    box.classList.toggle('none', !ranges.length);
    if (hasHighlights && ranges.length) CSS.highlights.set('find', new Highlight(...ranges));
    if (!ranges.length) { count.textContent = 'No results'; return; }
    if (keep >= 0) go(Math.min(keep, ranges.length - 1), !keepPlace);
    else go(firstBelowTop(), true);
  }

  /** The first match at or below the top of the window, so searching starts where the reader is. */
  function firstBelowTop() {
    for (var i = 0; i < ranges.length; i++) {
      var r = ranges[i].getBoundingClientRect();
      if (r.top >= 60 || (r.width === 0 && r.height === 0 && i === ranges.length - 1)) return i;
    }
    return 0;
  }

  function go(i, scroll) {
    if (!ranges.length) return;
    current = (i + ranges.length) % ranges.length;
    var r = ranges[current];
    if (hasHighlights) CSS.highlights.set('find-current', new Highlight(r));
    else { var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }
    count.textContent = (current + 1) + ' / ' + ranges.length + (ranges.length >= MAX ? '+' : '');
    if (scroll !== false) {
      var el = r.startContainer.parentElement;
      if (el) {
        el.scrollIntoView({ block: 'center', inline: 'nearest' });
        // scrollIntoView centres the whole element; for a long paragraph, centre the match itself
        var rect = r.getBoundingClientRect();
        if (rect.height && (rect.top < 70 || rect.bottom > window.innerHeight - 20)) window.scrollBy(0, rect.top - window.innerHeight / 2);
      }
    }
  }

  input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { run(false); }, 150); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); if (current < 0 && input.value) run(false); else go(current + (e.shiftKey ? -1 : 1)); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  $('find-next').addEventListener('click', function () { go(current + 1); });
  $('find-prev').addEventListener('click', function () { go(current - 1); });
  $('find-close').addEventListener('click', close);
  $('find-btn').addEventListener('click', open);
  caseBtn.addEventListener('click', function () {
    matchCase = !matchCase;
    caseBtn.setAttribute('aria-pressed', String(matchCase));
    run(false);
    input.focus();
  });

  document.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'f') { e.preventDefault(); open(); }
    else if (e.key === 'F3' || ((e.ctrlKey || e.metaKey) && k === 'g')) {
      e.preventDefault();
      if (box.hidden) open(); else go(current + (e.shiftKey ? -1 : 1));
    } else if (e.key === 'Escape' && !box.hidden && document.activeElement !== input) close();
  });

  // viewer.js calls this after each redraw
  window.XmlFind = { refresh: function () { if (!box.hidden && input.value) run(true); }, open: open };
})();
