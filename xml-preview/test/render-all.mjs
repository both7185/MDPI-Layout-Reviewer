// Renders every XML given on the command line in the preview page (headless Chromium) and reports
// page errors, broken links and anything the renderer could not place. Optional screenshots.
// Usage: node test/render-all.mjs [--shots <dir>] file.xml ...
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
let shots = null;
if (args[0] === '--shots') { shots = args[1]; args.splice(0, 2); fs.mkdirSync(shots, { recursive: true }); }
const page_ = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'index.html')).href;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error' && !/ERR_FILE_NOT_FOUND|net::|Failed to load resource/.test(m.text())) errors.push(m.text()); });
await page.goto(page_);
let bad = 0;
for (const f of args) {
  errors.length = 0;
  const xml = fs.readFileSync(f, 'utf8');
  await page.evaluate(([x, n]) => window.XmlPreview.show(x, n), [xml, path.basename(f)]);
  const r = await page.evaluate(() => ({
    err: document.getElementById('error-bar').hidden ? '' : document.getElementById('error-bar').textContent,
    title: (document.querySelector('.title') || {}).textContent || '',
    secs: document.querySelectorAll('#main section').length,
    figs: document.querySelectorAll('#main figure').length,
    tables: document.querySelectorAll('#main .table-wrap').length,
    eqs: document.querySelectorAll('#main .disp-formula').length,
    maths: document.querySelectorAll('#main math').length,
    refs: document.querySelectorAll('#main .ref-list li').length,
    unknown: [...new Set([...document.querySelectorAll('#main .unknown')].map(e => e.title))],
    notes: [...document.querySelectorAll('#notes li')].map(l => l.textContent),
    mfenced: document.querySelectorAll('#main mfenced').length,
  }));
  if (r.err || errors.length) bad++;
  console.log(`${path.basename(f)}: ${r.err ? 'XML ERROR ' + r.err : `${r.secs} sec, ${r.figs} fig, ${r.tables} tbl, ${r.eqs} eq, ${r.maths} math, ${r.refs} refs`}` +
    (r.unknown.length ? `\n   unknown: ${r.unknown.join(' ')}` : '') + (r.notes.length ? `\n   notes: ${r.notes.slice(0, 6).join(' | ')}${r.notes.length > 6 ? ` (+${r.notes.length - 6})` : ''}` : '') +
    (errors.length ? `\n   PAGE ERRORS: ${errors.join(' | ')}` : ''));
  if (shots) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(shots, path.basename(f).replace(/\.xml$/, '') + '-top.png') });
  }
}
await browser.close();
process.exit(bad ? 1 : 0);
