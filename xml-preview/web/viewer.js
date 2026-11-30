// Page logic: gets the XML (from the desktop app, or from a file picked in a browser), renders it
// with JatsRender, and re-renders in place when a new version arrives, keeping the scroll position.
/* global JatsRender */
(function () {
  'use strict';
  var host = window.chrome && window.chrome.webview ? window.chrome.webview : null;
  var $ = function (id) { return document.getElementById(id); };
  var version = 0;
  var blobImages = {};   // browser mode: image base name (lower case, no extension) -> blob URL
  var lastXml = null, lastName = '';

  document.body.classList.toggle('in-app', !!host);

  function baseName(p) { return p.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').toLowerCase(); }

  function imageUrl(src) {
    if (!src) return '';
    if (host) return 'https://files.preview.local/' + src.split(/[\\/]/).map(encodeURIComponent).join('/') + '?v=' + version;
    return blobImages[baseName(src)] || '';
  }

  // ---------- keeping the reader's place across re-renders ----------
  function anchor() {
    var main = $('main');
    var els = main.querySelectorAll('[id]');
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (r.bottom > 70) return { id: els[i].id, top: r.top };
    }
    return null;
  }
  function restore(a, y) {
    if (a) {
      var el = document.getElementById(a.id);
      if (el) { window.scrollBy(0, el.getBoundingClientRect().top - a.top); return; }
    }
    window.scrollTo(0, y);
  }

  function show(xml, name, info) {
    lastXml = xml; lastName = name || lastName;
    version++;
    var a = anchor(), y = window.scrollY;
    var r;
    try { r = JatsRender.render(xml, { imageUrl: imageUrl }); }
    catch (e) { r = { error: 'The preview crashed: ' + e.message }; console.error(e); }
    $('file-name').textContent = lastName || 'XML preview';
    document.title = (lastName ? lastName + ' – ' : '') + 'XML Preview';
    var bar = $('error-bar');
    if (r.error) {
      bar.hidden = false;
      bar.textContent = '';
      bar.appendChild(document.createTextNode(r.line ? 'XML error at line ' + r.line + (r.column ? ', column ' + r.column : '') + ': ' : 'XML error: '));
      var msg = document.createElement('span');
      msg.textContent = r.error.replace(/^error on line \d+ at column \d+:\s*/i, '');
      bar.appendChild(msg);
      bar.appendChild(document.createTextNode(lastXml && $('main').childNodes.length ? '  (showing the last version that could be read)' : ''));
      $('status').textContent = 'Not updated';
      $('status').className = 'status bad';
      $('empty').hidden = !!$('main').childNodes.length;
      return;
    }
    bar.hidden = true;
    $('empty').hidden = true;
    replace($('top'), r.top);
    replace($('nav'), r.nav);
    replace($('main'), r.main);
    replace($('side'), r.side);
    showNotes(r.notes);
    restore(a, y);
    $('status').textContent = (info && info.time ? 'Updated ' : 'Opened ') + new Date().toLocaleTimeString();
    $('status').className = 'status ok';
    flash();
    watchNav();
    if (window.XmlFind) window.XmlFind.refresh();
  }

  function replace(el, content) {
    el.textContent = '';
    (Array.isArray(content) ? content : [content]).forEach(function (c) { if (c) el.appendChild(c); });
  }

  function flash() {
    var s = $('status');
    s.classList.remove('flash'); void s.offsetWidth; s.classList.add('flash');
  }

  // ---------- problems found while drawing (broken links, uncited floats) ----------
  function showNotes(notes) {
    var btn = $('notes-btn'), list = $('notes');
    list.textContent = '';
    btn.hidden = !notes.length;
    btn.textContent = '⚠ ' + notes.length;
    btn.title = notes.length + ' thing(s) to check';
    notes.forEach(function (n) {
      var li = document.createElement('li');
      li.className = n.kind;
      li.textContent = n.text;
      if (n.target) li.dataset.target = n.target;
      list.appendChild(li);
    });
  }
  $('notes-btn').addEventListener('click', function () { $('notes').hidden = !$('notes').hidden; });
  $('notes').addEventListener('click', function (e) {
    var t = e.target.closest('li');
    if (t && t.dataset.target) go(t.dataset.target);
  });

  // ---------- navigation ----------
  function go(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (a) {
      var hrefAttr = a.getAttribute('href') || '';
      if (hrefAttr.charAt(0) === '#') { e.preventDefault(); go(decodeURIComponent(hrefAttr.slice(1))); return; }
      if (a.dataset.external || /^[a-z]+:/i.test(hrefAttr)) { e.preventDefault(); return; } // offline: links do not open
    }
    var img = e.target.closest('figure img');
    if (img) { var lb = $('lightbox'); lb.firstElementChild.src = img.src; lb.hidden = false; }
  });
  $('lightbox').addEventListener('click', function () { this.hidden = true; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('lightbox').hidden = true; });

  // The section list marks the section being read: the last one whose heading is above the
  // middle of the window.
  var navLinks = [], navTick = false;
  function watchNav() {
    navLinks = Array.prototype.map.call($('nav').querySelectorAll('a[data-target]'), function (a) {
      return { a: a, el: document.getElementById(a.dataset.target) };
    }).filter(function (x) { return x.el; });
    markNav();
  }
  function markNav() {
    navTick = false;
    var line = Math.min(window.innerHeight * 0.4, 300), cur = null;
    navLinks.forEach(function (x) { if (x.el.getBoundingClientRect().top <= line) cur = x; });
    if (!cur && navLinks.length) cur = navLinks[0];
    navLinks.forEach(function (x) { x.a.classList.toggle('active', x === cur); });
  }
  window.addEventListener('scroll', function () { if (!navTick) { navTick = true; requestAnimationFrame(markNav); } }, { passive: true });

  // ---------- getting the file ----------
  if (host) {
    host.addEventListener('message', function (e) {
      var m = e.data;
      if (typeof m === 'string') { try { m = JSON.parse(m); } catch (x) { return; } }
      if (m.type === 'xml') show(m.xml, m.name, { time: m.update });
      else if (m.type === 'gone') { $('status').textContent = 'File not found (renamed or deleted?)'; $('status').className = 'status bad'; }
    });
    $('open-btn').addEventListener('click', function () { host.postMessage({ type: 'open' }); });
    $('reload-btn').addEventListener('click', function () { host.postMessage({ type: 'reload' }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r')) { e.preventDefault(); host.postMessage({ type: 'reload' }); }
      else if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); host.postMessage({ type: 'open' }); }
    });
    host.postMessage({ type: 'ready' });
  } else {
    var input = $('file-input');
    $('open-btn').addEventListener('click', function () { input.click(); });
    $('reload-btn').addEventListener('click', function () { if (lastXml) show(lastXml, lastName, { time: true }); });
    input.addEventListener('change', function () { readFiles(input.files); input.value = ''; });
    document.addEventListener('dragover', function (e) { e.preventDefault(); });
    document.addEventListener('drop', function (e) { e.preventDefault(); readFiles(e.dataTransfer.files); });
  }

  function readFiles(files) {
    var xml = null;
    Array.prototype.forEach.call(files, function (f) {
      if (/\.xml$/i.test(f.name)) xml = f;
      else if (/\.(png|jpe?g|gif|bmp|webp|svg)$/i.test(f.name)) blobImages[baseName(f.name)] = URL.createObjectURL(f);
    });
    if (xml) xml.text().then(function (t) { show(t, xml.name); });
    else if (lastXml) show(lastXml, lastName, { time: true });
  }

  // For tests: window.XmlPreview.show(xmlText, name)
  window.XmlPreview = { show: show };
})();
