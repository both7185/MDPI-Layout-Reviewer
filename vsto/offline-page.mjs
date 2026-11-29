// Makes the add-in's copy of the reviewer page fully offline (src/ and the website are unchanged).
// The website loads its fonts from Google. In the add-in those requests are blocked anyway, but a
// <link rel="preconnect"> still opens a connection to Google before any request is made, so the
// add-in build removes every <link> to another site. The page then uses the fonts installed in
// Windows.
// The build fails if the page still points anywhere online in a way the browser loads by itself
// (link, script, img, iframe, source, embed, object, CSS @import or url()).
// Usage: node offline-page.mjs <path to web\index.html>
import fs from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('usage: node offline-page.mjs <index.html>'); process.exit(2); }
let html = fs.readFileSync(file, 'utf8');

const before = html.length;
let removed = 0;
html = html.replace(/<link\b[^>]*\bhref\s*=\s*["']?(?:https?:)?\/\/[^>]*>\s*/gi, () => { removed++; return ''; });

// Things a browser fetches on its own, pointing at another site.
const online = [
  /<(?:script|img|iframe|source|embed|audio|video|track|input)\b[^>]*\bsrc\s*=\s*["']?(?:https?:)?\/\//i,
  /<(?:object)\b[^>]*\bdata\s*=\s*["']?(?:https?:)?\/\//i,
  /<link\b[^>]*\bhref\s*=\s*["']?(?:https?:)?\/\//i,
  /@import\s+(?:url\()?\s*["']?(?:https?:)?\/\//i,
  /url\(\s*["']?(?:https?:)?\/\//i,
];
const hit = online.map(r => html.match(r)).find(Boolean);
if (hit) {
  console.error(`offline-page: the page still loads something online: ${hit[0].slice(0, 120)}`);
  process.exit(1);
}

fs.writeFileSync(file, html);
console.log(`offline-page: removed ${removed} online <link> tag(s) (${before - html.length} bytes); no online resources left`);
