using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Word = Microsoft.Office.Interop.Word;

namespace MdpiReviewerAddIn
{
    /// <summary>
    /// Task pane that shows the reviewer page (the same page as the website) in WebView2.
    /// Every request that is not to the two local hosts below is refused, so the page runs
    /// fully offline and no document can leave the computer.
    /// </summary>
    public class ReviewerPane : UserControl
    {
        public const string Title = "MDPI Layout Reviewer";
        private const string AppHost = "reviewer.local";        // -> <add-in folder>\web
        private const string InboxHost = "inbox.reviewer.local"; // -> %LOCALAPPDATA%\MDPILayoutReviewer\inbox

        private readonly WebView2 web;
        private bool pageReady;
        private string pendingName;      // document copied before the page finished loading
        private string lastDocPath;      // the document last sent, to suggest a save folder

        public ReviewerPane()
        {
            web = new WebView2 { Dock = DockStyle.Fill };
            Controls.Add(web);
            Load += async (s, e) => await InitAsync();
        }

        private async Task InitAsync()
        {
            try
            {
                if (!File.Exists(Path.Combine(AddInPaths.WebFolder, "index.html")))
                {
                    Fail("The reviewer page is missing (" + AddInPaths.WebFolder + "\\index.html). Build the add-in again.");
                    return;
                }
                AddInPaths.UseLoaderFromAddInFolder();
                Directory.CreateDirectory(AddInPaths.WebViewData);

                // Turn off WebView2's own background traffic (updates, sync, pings, SmartScreen).
                var options = new CoreWebView2EnvironmentOptions(
                    "--disable-background-networking --disable-component-update --disable-sync " +
                    "--no-pings --disable-domain-reliability --disable-features=msSmartScreenProtection");
                var env = await CoreWebView2Environment.CreateAsync(null, AddInPaths.WebViewData, options);
                await web.EnsureCoreWebView2Async(env);
                var core = web.CoreWebView2;

                var s = core.Settings;
#if DEBUG
                s.AreDevToolsEnabled = true;
#else
                s.AreDevToolsEnabled = false;
#endif
                s.IsStatusBarEnabled = false;
                s.IsPasswordAutosaveEnabled = false;
                s.IsGeneralAutofillEnabled = false;
                s.AreHostObjectsAllowed = false;
                s.IsWebMessageEnabled = true;
                s.IsReputationCheckingRequired = false;

                core.SetVirtualHostNameToFolderMapping(AppHost, AddInPaths.WebFolder, CoreWebView2HostResourceAccessKind.Deny);
                core.SetVirtualHostNameToFolderMapping(InboxHost, AddInPaths.Inbox, CoreWebView2HostResourceAccessKind.Allow);

                // Offline guard: refuse anything that is not one of the two local hosts.
                core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += (o, e) =>
                {
                    if (!IsLocal(e.Request.Uri))
                        e.Response = core.Environment.CreateWebResourceResponse(null, 403, "Blocked: offline add-in", "");
                };
                core.NavigationStarting += (o, e) => { if (!IsLocal(e.Uri)) e.Cancel = true; };
                core.NewWindowRequested += (o, e) => { e.Handled = true; };

                core.DownloadStarting += OnDownloadStarting;
                core.WebMessageReceived += OnWebMessage;
                core.NavigationCompleted += async (o, e) =>
                {
                    pageReady = e.IsSuccess;
                    if (!e.IsSuccess) { Fail("The reviewer page did not load (" + e.WebErrorStatus + ")."); return; }
                    if (pendingName != null) { var n = pendingName; pendingName = null; await SendToPageAsync(n); }
                };
                core.Navigate("https://" + AppHost + "/index.html");
            }
            catch (WebView2RuntimeNotFoundException)
            {
                Fail("Microsoft Edge WebView2 Runtime is not installed. Ask IT to install it (Evergreen Runtime), then restart Word.");
            }
            catch (Exception ex)
            {
                Fail("The reviewer could not start: " + ex.Message);
            }
        }

        private static bool IsLocal(string uri)
        {
            Uri u;
            if (!Uri.TryCreate(uri, UriKind.Absolute, out u)) return false;
            if (u.Scheme == "data" || u.Scheme == "blob" || u.Scheme == "about") return true;
            return u.Scheme == Uri.UriSchemeHttps &&
                   (u.Host.Equals(AppHost, StringComparison.OrdinalIgnoreCase) ||
                    u.Host.Equals(InboxHost, StringComparison.OrdinalIgnoreCase));
        }

        /// <summary>Copies the document to the inbox and loads it into the page's Layout check.</summary>
        public async Task CheckDocumentAsync(Word.Document doc)
        {
            try
            {
                if (string.IsNullOrEmpty(doc.Path))
                {
                    Info("Save this document as .docx first, then press Check this document again.");
                    return;
                }
                var path = doc.FullName;
                if (path.StartsWith("http", StringComparison.OrdinalIgnoreCase))
                {
                    Info("This document is stored online (OneDrive/SharePoint). Save a copy on this computer (File > Save a Copy > This PC), open it, and check that copy.");
                    return;
                }
                if (!path.EndsWith(".docx", StringComparison.OrdinalIgnoreCase))
                {
                    Info("Only .docx files can be checked. Use File > Save As > Word Document (*.docx), then check again.");
                    return;
                }
                if (!doc.Saved)
                {
                    var r = MessageBox.Show("This document has unsaved changes.\n\nYes: save, then check.\nNo: check the last saved version.",
                        Title, MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
                    if (r == DialogResult.Cancel) return;
                    if (r == DialogResult.Yes) doc.Save();
                }

                var name = Path.GetFileName(path);
                AddInPaths.ClearInbox();
                // Word keeps the file open, so read it with sharing allowed.
                using (var src = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (var dst = File.Create(Path.Combine(AddInPaths.Inbox, name)))
                    await src.CopyToAsync(dst);
                lastDocPath = path;

                if (!pageReady) { pendingName = name; return; }
                await SendToPageAsync(name);
            }
            catch (Exception ex)
            {
                Fail("Could not read this document: " + ex.Message);
            }
        }

        private async Task SendToPageAsync(string name)
        {
            // The page reads the copy over the local inbox host and puts it into the Check tab's file
            // input, exactly as if it had been picked by hand. The user then presses the page's button.
            var script = @"(async () => {
  const name = " + JsString(name) + @";
  try {
    const r = await fetch('https://" + InboxHost + @"/' + encodeURIComponent(name));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const f = new File([await r.blob()], name, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    document.getElementById('tab-btn-check').click();
    const docx = document.getElementById('kmode-docx');
    if (docx && !docx.checked) { docx.checked = true; docx.dispatchEvent(new Event('change', { bubbles: true })); }
    const input = document.getElementById('file');
    const dt = new DataTransfer(); dt.items.add(f); input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    chrome.webview.postMessage('loaded');
  } catch (e) { chrome.webview.postMessage('error:' + e.message); }
})();";
            await web.CoreWebView2.ExecuteScriptAsync(script);
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string m;
            try { m = e.TryGetWebMessageAsString(); } catch { return; }
            if (m == "loaded") AddInPaths.ClearInbox(); // the page holds the file in memory now
            else if (m != null && m.StartsWith("error:")) { AddInPaths.ClearInbox(); Fail("The reviewer could not open the document: " + m.Substring(6)); }
        }

        /// <summary>The page's download buttons: ask where to save, then offer to open the result.</summary>
        private void OnDownloadStarting(object sender, CoreWebView2DownloadStartingEventArgs e)
        {
            var deferral = e.GetDeferral();
            BeginInvoke(new Action(() =>
            {
                try
                {
                    var suggested = Path.GetFileName(e.ResultFilePath);
                    var ext = Path.GetExtension(suggested).ToLowerInvariant();
                    using (var dlg = new SaveFileDialog
                    {
                        FileName = suggested,
                        InitialDirectory = lastDocPath != null ? Path.GetDirectoryName(lastDocPath)
                                                               : Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),
                        Filter = ext == ".docx" ? "Word document (*.docx)|*.docx" : ext == ".txt" ? "Text file (*.txt)|*.txt" : "All files (*.*)|*.*",
                        OverwritePrompt = true,
                        Title = "Save the result",
                    })
                    {
                        if (dlg.ShowDialog(this) != DialogResult.OK) { e.Cancel = true; return; }
                        if (lastDocPath != null && string.Equals(Path.GetFullPath(dlg.FileName), Path.GetFullPath(lastDocPath), StringComparison.OrdinalIgnoreCase))
                        {
                            Info("That file is open in Word. Save the result under another name.");
                            e.Cancel = true;
                            return;
                        }
                        var target = dlg.FileName;
                        e.ResultFilePath = target;
                        e.Handled = true; // no browser download bubble
                        var op = e.DownloadOperation;
                        op.StateChanged += (o, a) =>
                        {
                            if (op.State == CoreWebView2DownloadState.Completed)
                                BeginInvoke(new Action(() => OfferToOpen(target)));
                            else if (op.State == CoreWebView2DownloadState.Interrupted)
                                BeginInvoke(new Action(() => Fail("Saving failed: " + op.InterruptReason)));
                        };
                    }
                }
                catch (Exception ex) { e.Cancel = true; Fail("Saving failed: " + ex.Message); }
                finally { deferral.Complete(); }
            }));
        }

        private void OfferToOpen(string path)
        {
            if (!path.EndsWith(".docx", StringComparison.OrdinalIgnoreCase)) { Info("Saved: " + path); return; }
            var r = MessageBox.Show("Saved:\n" + path + "\n\nOpen it in Word now?", Title, MessageBoxButtons.YesNo, MessageBoxIcon.Information);
            if (r == DialogResult.Yes)
            {
                try { Globals.ThisAddIn.Application.Documents.Open(path); }
                catch (Exception ex) { Fail("Could not open the file: " + ex.Message); }
            }
        }

        private static string JsString(string s)
        {
            var b = new StringBuilder("\"");
            foreach (var c in s)
            {
                if (c == '"' || c == '\\') b.Append('\\').Append(c);
                else if (c < 0x20 || c == (char)0x2028 || c == (char)0x2029) b.AppendFormat("\\u{0:x4}", (int)c);
                else b.Append(c);
            }
            return b.Append('"').ToString();
        }

        private void Info(string text) { MessageBox.Show(text, Title, MessageBoxButtons.OK, MessageBoxIcon.Information); }
        private void Fail(string text) { MessageBox.Show(text, Title, MessageBoxButtons.OK, MessageBoxIcon.Warning); }

        protected override void Dispose(bool disposing)
        {
            if (disposing) { web.Dispose(); AddInPaths.ClearInbox(); }
            base.Dispose(disposing);
        }
    }
}
