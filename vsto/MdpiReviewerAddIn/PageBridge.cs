namespace MdpiReviewerAddIn
{
    /// <summary>
    /// Script and style the add-in adds to the reviewer page (src/ itself is not changed).
    /// The ribbon drives the page through this script: it puts files into the page's own file
    /// inputs, sets the page's own options and clicks the page's own buttons, so the checks are
    /// exactly those of the website. The style hides the page's forms so the pane shows results only.
    ///
    /// Messages are plain strings whose fields are separated by character 31 (unit separator).
    ///   host -> page: check|&lt;inbox path&gt;|main|ref|doc     (flags are 1 or 0)
    ///                 compare|&lt;main|ref|xml|pdf&gt;|&lt;inbox path of Original/Word/PDF&gt;|&lt;inbox path of Done/XML&gt;
    ///                 save|check   or   save|cmp
    ///   page -> host: read|&lt;inbox path&gt;                    (the page holds the file now)
    ///                 state|checkDone|cmpDone|busy|&lt;check save label&gt;|&lt;compare save label&gt;
    ///                 error|&lt;text&gt;
    /// </summary>
    internal static class PageBridge
    {
        public const char Sep = (char)31;

        public const string Script = @"(() => {
  if (window.__mdpiBridge) return;
  window.__mdpiBridge = true;
  const SEP = String.fromCharCode(31);
  const post = (...f) => chrome.webview.postMessage(f.join(SEP));
  const $ = id => document.getElementById(id);
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  async function inboxFile(rel) {
    const url = 'https://inbox.reviewer.local/' + rel.split('/').map(encodeURIComponent).join('/');
    const r = await fetch(url);
    if (!r.ok) throw new Error('could not read the file (HTTP ' + r.status + ')');
    const name = rel.split('/').pop();
    const f = new File([await r.blob()], name, { type: /\.xml$/i.test(name) ? 'application/xml' : /\.pdf$/i.test(name) ? 'application/pdf' : DOCX });
    post('read', rel);
    return f;
  }
  function putFile(input, f) {
    const dt = new DataTransfer(); dt.items.add(f); input.files = dt.files; fire(input, 'change');
  }
  function setChecked(el, v) { if (el && el.checked !== v) { el.checked = v; fire(el, 'change'); } }

  async function check(rel, main, ref, doc) {
    $('tab-btn-check').click();
    document.querySelectorAll('input[name=part]').forEach(x => {
      x.checked = x.value === 'main' ? main : x.value === 'ref' ? ref : x.value === 'doc' ? doc : x.checked;
    });
    putFile($('file'), await inboxFile(rel));
    if ($('run').disabled) return;   // the page did not take the file; its status line says why
    $('run').click();
  }
  async function compare(mode, relO, relD) {
    $('tab-btn-cmp').click();
    setChecked($('cmode-' + mode), true);
    putFile($('file-o'), await inboxFile(relO));
    putFile($('file-d'), await inboxFile(relD));
    if ($('cmp-run').disabled) return;
    $('cmp-run').click();
  }

  chrome.webview.addEventListener('message', async e => {
    const m = String(e.data).split(SEP);
    last = '';   // always report the state after this command, even if it looks the same as before
    try {
      if (m[0] === 'check') await check(m[1], m[2] === '1', m[3] === '1', m[4] === '1');
      else if (m[0] === 'compare') await compare(m[1], m[2], m[3]);
      else if (m[0] === 'save') { const b = $(m[1] === 'cmp' ? 'cmp-dl' : 'dl'); if (b) b.click(); }
    } catch (err) { post('error', err && err.message || String(err)); }
    later();
  });

  let last = '';
  function report() {
    const vis = id => { const el = $(id); return !!el && !el.hidden; };
    const busy = ['run', 'cmp-run'].some(id => { const el = $(id); return !!el && el.classList.contains('busy'); });
    const s = [vis('results') ? 1 : 0, vis('cmp-results') && vis('cmp-dl') ? 1 : 0, busy ? 1 : 0,
               ($('dl') || {}).textContent || '', ($('cmp-dl') || {}).textContent || ''].join(SEP);
    if (s !== last) { last = s; chrome.webview.postMessage('state' + SEP + s); }
  }
  let timer = 0;
  const later = () => { clearTimeout(timer); timer = setTimeout(report, 60); };

  function start() {
    const st = document.createElement('style');
    st.id = 'mdpi-addin-style';
    st.textContent = '__CSS__';
    document.head.appendChild(st);
    new MutationObserver(later).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'disabled'] });
    report();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();";

        /// <summary>
        /// Results-only pane: the controls live on the ribbon, so hide the page header, the tab bar,
        /// the drop zones, options and run buttons. The chosen file names and the status line stay.
        /// Selectors come from src/index.html and src/styles/app.css.
        /// </summary>
        public const string Css =
            "header.top,.tabs{display:none!important}" +
            ".wrap{max-width:none!important;padding:10px 12px 28px!important}" +
            ".grid{grid-template-columns:minmax(0,1fr)!important;gap:10px!important}" +
            ".rail{padding:10px 14px!important}" +
            ".rail .step-h,.rail .seg,.rail .drop,.rail fieldset,#k-xml,#run,#cmp-run,#k-note{display:none!important}" +
            ".rail .step{margin:0!important;padding:0!important;border:0!important}" +
            ".rail .slot{margin:0!important}" +
            ".rail:not(:has(.file:not(:empty),.status:not(:empty))){display:none!important}" +
            ".rail .slot:not(:has(.file:not(:empty))){display:none!important}";

        /// <summary>The script with the style put in (the style has no quotes or backslashes).</summary>
        public static string FullScript { get { return Script.Replace("__CSS__", Css); } }
    }
}
