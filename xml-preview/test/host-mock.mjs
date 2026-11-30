// Runs the page as the desktop program shows it (a fake window.chrome.webview) and checks the
// messages, live update keeping the scroll position, and the error bar for a broken file.
// Usage: node test/host-mock.mjs file.xml [screenshot-dir]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const [xmlFile, shots] = process.argv.slice(2);
const xml = fs.readFileSync(xmlFile, 'utf8');
const url = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'index.html')).href;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.addInitScript(() => {
  const listeners = [];
  window.__sent = [];
  window.chrome = { webview: {
    postMessage: m => window.__sent.push(m),
    addEventListener: (t, f) => listeners.push(f),
  } };
  window.__deliver = json => listeners.forEach(f => f({ data: JSON.parse(json) }));
});
await page.goto(url);
const send = m => page.evaluate(j => window.__deliver(j), JSON.stringify(m));
let fail = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fail++; };

check((await page.evaluate(() => window.__sent)).some(m => m.type === 'ready'), 'page says ready');
check(await page.evaluate(() => document.body.classList.contains('in-app')), 'page knows it runs in the program');

await send({ type: 'xml', update: false, name: 'a.xml', path: 'C:\\x\\a.xml', xml });
check(await page.evaluate(() => !!document.querySelector('.title')), 'article drawn');
const src = await page.evaluate(() => (document.querySelector('figure img') || {}).src || '');
check(!src || src.startsWith('https://files.preview.local/'), 'images asked from the program: ' + src.slice(0, 70));

// scroll to section 5, change the text above it, send again: the same heading must stay on screen
await page.evaluate(() => { const h = document.querySelectorAll('#main h2')[5]; h.scrollIntoView(); window.scrollBy(0, -100); });
const before = await page.evaluate(() => { const h = document.querySelectorAll('#main h2')[5]; return [h.textContent, Math.round(h.getBoundingClientRect().top)]; });
const changed = xml.replace(/<\/abstract>/, '<p>An extra paragraph added at the top to move everything down. An extra paragraph added at the top to move everything down. An extra paragraph added at the top to move everything down.</p></abstract>');
await send({ type: 'xml', update: true, name: 'a.xml', path: 'C:\\x\\a.xml', xml: changed });
const after = await page.evaluate(() => { const h = document.querySelectorAll('#main h2')[5]; return [h.textContent, Math.round(h.getBoundingClientRect().top)]; });
check(before[0] === after[0] && Math.abs(before[1] - after[1]) < 3, `place kept after update (${before[1]} -> ${after[1]})`);
check(/Updated/.test(await page.textContent('#status')), 'status says Updated');

// broken XML: error bar with a line number, last good version stays
const broken = changed.replace('</title-group>', '</title-grop>');
await send({ type: 'xml', update: true, name: 'a.xml', path: 'C:\\x\\a.xml', xml: broken });
const bar = await page.evaluate(() => ({ hidden: document.getElementById('error-bar').hidden, text: document.getElementById('error-bar').textContent }));
check(!bar.hidden && /line \d+/.test(bar.text), 'error bar: ' + bar.text.slice(0, 140));
check(await page.evaluate(() => !!document.querySelector('.title')), 'last good version still shown');
if (shots) await page.screenshot({ path: path.join(shots, 'error-bar.png') });

// fixed again
await send({ type: 'xml', update: true, name: 'a.xml', path: 'C:\\x\\a.xml', xml });
check(await page.evaluate(() => document.getElementById('error-bar').hidden), 'error bar gone after fix');

// buttons and keys ask the program
await page.click('#reload-btn'); await page.keyboard.press('F5'); await page.keyboard.press('Control+o');
const sent = await page.evaluate(() => window.__sent.map(m => m.type));
check(sent.filter(t => t === 'reload').length === 2 && sent.includes('open'), 'Reload button, F5 and Ctrl+O reach the program: ' + sent.join(','));
check(!errors.length, 'no page errors ' + errors.join(' | '));
await browser.close();
process.exit(fail ? 1 : 0);
