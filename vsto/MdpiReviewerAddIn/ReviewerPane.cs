using System;
using System.Collections.Generic;
using System.IO;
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
    /// fully offline and no document can leave the computer. The ribbon drives the page
    /// (see PageBridge), and the pane shows the results only.
    /// </summary>
    public class ReviewerPane : UserControl
    {
        public const string Title = "MDPI Layout Reviewer";
        private const string AppHost = "reviewer.local";        // -> <add-in folder>\web
        private const string InboxHost = "inbox.reviewer.local"; // -> %LOCALAPPDATA%\MDPILayoutReviewer\inbox

        /// <summary>
        /// WebView2 start-up switches. The first line turns off WebView2's own background traffic
        /// (updates, sync, pings, SmartScreen). The second cuts this WebView2 off from the network
        /// altogether: no host name resolves, and anything addressed by IP goes to a proxy on this
        /// computer that does not exist. The page needs no network: its two hosts are local folders.
        /// vsto\verify-offline.ps1 uses the same switches.
        /// </summary>
        internal const string BrowserArguments =
            "--disable-background-networking --disable-component-update --disable-sync " +
            "--no-pings --disable-domain-reliability --disable-features=msSmartScreenProtection " +
            "--host-resolver-rules=\"MAP * ~NOTFOUND\" --proxy-server=\"http://127.0.0.1:9\" --proxy-bypass-list=\"<-loopback>\"";

        private readonly WebView2 web;
        private bool pageReady;
        private readonly List<string> pending = new List<string>(); // messages sent before the page loaded
        private string lastDocPath;      // the document last checked, to suggest a save folder

        /// <summary>The page has Layout check results that can be saved.</summary>
        public bool CheckDone { get; private set; }
        /// <summary>The page has Content compare results that can be saved.</summary>
        public bool CompareDone { get; private set; }
        /// <summary>A check or comparison is running (or was just sent to the page).</summary>
        public bool Busy { get; private set; }
        /// <summary>The page's own label of its save button ("Download Word file with comments" etc.).</summary>
        public string CheckSaveLabel { get; private set; }
        public string CompareSaveLabel { get; private set; }

        /// <summary>Raised when the values above change, so the ribbon can refresh.</summary>
        public event EventHandler StateChanged;

        public ReviewerPane()
        {
            web = new WebView2 { Dock = DockStyle.Fill };
            Controls.Add(web);
            // WebView2 must be set up and used on this (the UI) thread, so the awaits in InitAsync
            // need the WinForms context, which Office may have dropped (e.g. after a file dialog).
            Load += async (s, e) => { ThisAddIn.EnsureUiContext(); await InitAsync(); };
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

                var options = new CoreWebView2EnvironmentOptions(BrowserArguments);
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
                core.NavigationCompleted += (o, e) =>
                {
                    pageReady = e.IsSuccess;
                    if (!e.IsSuccess) { Fail("The reviewer page did not load (" + e.WebErrorStatus + ")."); return; }
                    foreach (var m in pending) core.PostWebMessageAsString(m);
                    pending.Clear();
                };
                // The ribbon's link to the page, and the results-only style.
                await core.AddScriptToExecuteOnDocumentCreatedAsync(PageBridge.FullScript);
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

        /// <summary>
        /// Checks that a Word document can be read as a local, saved .docx (asks to save unsaved
        /// changes). Returns its path, or null after telling the user why not.
        /// </summary>
        public static string ReadableDocxPath(Word.Document doc)
        {
            if (string.IsNullOrEmpty(doc.Path))
            {
                Info("Save this document as .docx first, then try again.");
                return null;
            }
            var path = doc.FullName;
            if (path.StartsWith("http", StringComparison.OrdinalIgnoreCase))
            {
                Info("This document is stored online (OneDrive/SharePoint). Save a copy on this computer (File > Save a Copy > This PC), open it, and use that copy.");
                return null;
            }
            if (!path.EndsWith(".docx", StringComparison.OrdinalIgnoreCase))
            {
                Info("Only .docx files can be checked. Use File > Save As > Word Document (*.docx), then try again.");
                return null;
            }
            if (!doc.Saved)
            {
                var r = MessageBox.Show("This document has unsaved changes.\n\nYes: save, then continue.\nNo: use the last saved version.",
                    Title, MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
                if (r == DialogResult.Cancel) return null;
                if (r == DialogResult.Yes) doc.Save();
            }
            return path;
        }

        /// <summary>Layout check of a .docx or .xml file, with the parts to check (.docx only).</summary>
        // The copy is synchronous on purpose: after a file dialog, Office can leave the UI thread
        // without a SynchronizationContext, so an await here resumed on a worker thread and
        // WebView2 refused the call ("CoreWebView2 can only be accessed from the UI thread").
        public Task CheckAsync(string path, bool main, bool refs, bool whole, bool isOpenDocument)
        {
            try
            {
                AddInPaths.ClearInbox();
                var rel = CopyToInbox(path, "c");
                if (isOpenDocument) lastDocPath = path;
                Send("check", rel, main ? "1" : "0", refs ? "1" : "0", whole ? "1" : "0");
            }
            catch (Exception ex) { Fail("Could not read the file: " + ex.Message); }
            return Task.CompletedTask;
        }

        /// <summary>
        /// Content compare. mode is main, ref, xml or pdf. original is the Original .docx (for xml
        /// the Word .docx, for pdf the .pdf); done is the Done .docx (for xml and pdf the .xml).
        /// </summary>
        public Task CompareAsync(string mode, string original, string done, string openDocumentPath)
        {
            try
            {
                AddInPaths.ClearInbox();
                var relO = CopyToInbox(original, "o");
                var relD = CopyToInbox(done, "d");
                lastDocPath = openDocumentPath;
                Send("compare", mode, relO, relD);
            }
            catch (Exception ex) { Fail("Could not read the files: " + ex.Message); }
            return Task.CompletedTask;
        }

        /// <summary>Presses the page's save button for the Layout check ("check") or the comparison ("cmp").</summary>
        public void Save(string which) { Send("save", which); }

        /// <summary>Copies a file into its own inbox subfolder (Original and Done may have the same name).</summary>
        private static string CopyToInbox(string path, string slot)
        {
            var name = Path.GetFileName(path);
            var dir = Path.Combine(AddInPaths.Inbox, slot);
            Directory.CreateDirectory(dir);
            // Word keeps open files locked for writing, so read with sharing allowed.
            using (var src = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            using (var dst = File.Create(Path.Combine(dir, name)))
                src.CopyTo(dst);
            return slot + "/" + name;
        }

        private void Send(params string[] fields)
        {
            // WebView2 may only be called on the thread that created it.
            if (InvokeRequired) { BeginInvoke(new Action(() => Send(fields))); return; }
            var m = string.Join(PageBridge.Sep.ToString(), fields);
            if (fields[0] != "save") { Busy = true; RaiseStateChanged(); }
            if (pageReady) web.CoreWebView2.PostWebMessageAsString(m);
            else pending.Add(m);
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string m;
            try { m = e.TryGetWebMessageAsString(); } catch { return; }
            if (m == null) return;
            var f = m.Split(PageBridge.Sep);
            switch (f[0])
            {
                case "read":   // the page holds this file in memory now
                    if (f.Length > 1) AddInPaths.DeleteFromInbox(f[1]);
                    break;
                case "state":
                    if (f.Length < 6) return;
                    CheckDone = f[1] == "1";
                    CompareDone = f[2] == "1";
                    Busy = f[3] == "1";
                    CheckSaveLabel = f[4].Trim();
                    CompareSaveLabel = f[5].Trim();
                    RaiseStateChanged();
                    break;
                case "error":
                    AddInPaths.ClearInbox();
                    Busy = false;
                    RaiseStateChanged();
                    Fail("The reviewer could not open the file: " + (f.Length > 1 ? f[1] : ""));
                    break;
            }
        }

        private void RaiseStateChanged()
        {
            var h = StateChanged;
            if (h != null) h(this, EventArgs.Empty);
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
                        if (IsOpenInWord(dlg.FileName))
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

        private static bool IsOpenInWord(string path)
        {
            try
            {
                var full = Path.GetFullPath(path);
                foreach (Word.Document d in Globals.ThisAddIn.Application.Documents)
                    if (string.Equals(d.FullName, full, StringComparison.OrdinalIgnoreCase)) return true;
            }
            catch { }
            return false;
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

        internal static void Info(string text) { MessageBox.Show(text, Title, MessageBoxButtons.OK, MessageBoxIcon.Information); }
        internal static void Fail(string text) { MessageBox.Show(text, Title, MessageBoxButtons.OK, MessageBoxIcon.Warning); }

        protected override void Dispose(bool disposing)
        {
            if (disposing) { web.Dispose(); AddInPaths.ClearInbox(); }
            base.Dispose(disposing);
        }
    }
}
