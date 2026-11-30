using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace XmlPreview
{
    /// <summary>
    /// One window with WebView2 showing web\index.html. The XML file is read here and handed to the
    /// page as text; the page lays it out. The file's folder is watched, and every save (from any
    /// editor) sends the new text. Figure images are served from the XML's folder; TIFF and BMP are
    /// turned into PNG on the fly because a browser cannot show TIFF.
    ///
    /// Offline in two layers, as in the Word add-in: every request that is not to the two local
    /// hosts below is refused here, and WebView2 itself is started cut off from the network.
    /// </summary>
    public class MainForm : Form
    {
        private const string AppHost = "app.preview.local";     // -> <program folder>\web
        private const string FilesHost = "files.preview.local"; // -> the open XML's folder (images only)

        /// <summary>Same switches as the Word add-in (vsto\MdpiReviewerAddIn\ReviewerPane.cs).</summary>
        private const string BrowserArguments =
            "--disable-background-networking --disable-component-update --disable-sync " +
            "--no-pings --disable-domain-reliability --disable-features=msSmartScreenProtection " +
            "--host-resolver-rules=\"MAP * ~NOTFOUND\" --proxy-server=\"http://127.0.0.1:9\" --proxy-bypass-list=\"<-loopback>\"";

        private static readonly string ProgramFolder = Path.GetDirectoryName(Application.ExecutablePath);
        private static readonly string DataFolder = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MDPIXmlPreview");
        private static readonly string LastFileStore = Path.Combine(DataFolder, "last-file.txt");
        private static readonly string[] ImageExtensions = { ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".tif", ".tiff", ".svg", ".webp" };

        private readonly WebView2 web;
        private bool pageReady;
        private string xmlPath;
        private FileSystemWatcher watcher;
        private readonly Timer debounce = new Timer { Interval = 250 };
        private bool pendingIsUpdate;
        private readonly Dictionary<string, byte[]> pngCache = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);

        public MainForm(string startFile)
        {
            Text = "XML Preview";
            StartPosition = FormStartPosition.WindowsDefaultBounds;
            WindowState = FormWindowState.Maximized;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            web = new WebView2 { Dock = DockStyle.Fill };
            Controls.Add(web);

            debounce.Tick += (s, e) => { debounce.Stop(); SendFile(pendingIsUpdate); };

            xmlPath = startFile;
            if (xmlPath == null)
            {
                try { var last = File.ReadAllText(LastFileStore).Trim(); if (File.Exists(last)) xmlPath = last; } catch { }
            }
            Load += async (s, e) => await InitAsync();
            FormClosed += (s, e) => { if (watcher != null) watcher.Dispose(); };
        }

        private async Task InitAsync()
        {
            try
            {
                var webFolder = Path.Combine(ProgramFolder, "web");
                if (!File.Exists(Path.Combine(webFolder, "index.html")))
                {
                    Fail("The preview page is missing (" + webFolder + "\\index.html). Build the program again.");
                    return;
                }
                Directory.CreateDirectory(DataFolder);
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(DataFolder, "WebView2"),
                    new CoreWebView2EnvironmentOptions(BrowserArguments));
                await web.EnsureCoreWebView2Async(env);
                var core = web.CoreWebView2;

                var s = core.Settings;
#if DEBUG
                s.AreDevToolsEnabled = true;
#else
                s.AreDevToolsEnabled = false;
#endif
                s.AreBrowserAcceleratorKeysEnabled = false; // F5 / Ctrl+O go to the page, which asks us
                s.IsStatusBarEnabled = false;
                s.IsPasswordAutosaveEnabled = false;
                s.IsGeneralAutofillEnabled = false;
                s.AreHostObjectsAllowed = false;
                s.IsWebMessageEnabled = true;
                s.IsReputationCheckingRequired = false;
                s.AreDefaultContextMenusEnabled = true;

                core.SetVirtualHostNameToFolderMapping(AppHost, webFolder, CoreWebView2HostResourceAccessKind.Allow);

                // Offline guard, and the image server for the XML's folder.
                core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += OnResourceRequested;
                core.NavigationStarting += (o, e) => { if (!IsHost(e.Uri, AppHost)) e.Cancel = true; };
                core.NewWindowRequested += (o, e) => { e.Handled = true; };
                core.DownloadStarting += (o, e) => { e.Cancel = true; };
                core.WebMessageReceived += OnWebMessage;
                core.NavigationCompleted += (o, e) =>
                {
                    if (!e.IsSuccess) Fail("The preview page did not load (" + e.WebErrorStatus + ").");
                };
                core.Navigate("https://" + AppHost + "/index.html");
            }
            catch (WebView2RuntimeNotFoundException)
            {
                Fail("Microsoft Edge WebView2 Runtime is not installed. Ask IT to install it (Evergreen Runtime), then start XML Preview again.");
            }
            catch (Exception ex)
            {
                Fail("XML Preview could not start: " + ex.Message);
            }
        }

        private static bool IsHost(string uri, string host)
        {
            Uri u;
            return Uri.TryCreate(uri, UriKind.Absolute, out u) && u.Scheme == Uri.UriSchemeHttps &&
                   u.Host.Equals(host, StringComparison.OrdinalIgnoreCase);
        }

        private static bool IsLocal(string uri)
        {
            Uri u;
            if (!Uri.TryCreate(uri, UriKind.Absolute, out u)) return false;
            if (u.Scheme == "data" || u.Scheme == "blob" || u.Scheme == "about") return true;
            return IsHost(uri, AppHost) || IsHost(uri, FilesHost);
        }

        // ---------------- messages from the page ----------------

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string json;
            try { json = e.WebMessageAsJson; } catch { return; }
            if (json.Contains("\"ready\""))
            {
                pageReady = true;
                if (xmlPath != null) OpenFile(xmlPath);
            }
            else if (json.Contains("\"open\"")) ChooseFile();
            else if (json.Contains("\"reload\"")) { lock (pngCache) pngCache.Clear(); SendFile(true); }
        }

        private void ChooseFile()
        {
            using (var dlg = new OpenFileDialog
            {
                Title = "Open a JATS XML file",
                Filter = "XML files (*.xml)|*.xml|All files (*.*)|*.*",
                InitialDirectory = xmlPath != null ? Path.GetDirectoryName(xmlPath) : "",
            })
            {
                if (dlg.ShowDialog(this) == DialogResult.OK) OpenFile(dlg.FileName);
            }
        }

        private void OpenFile(string path)
        {
            xmlPath = Path.GetFullPath(path);
            lock (pngCache) pngCache.Clear();
            try { File.WriteAllText(LastFileStore, xmlPath); } catch { }
            Text = Path.GetFileName(xmlPath) + " – XML Preview";
            Watch();
            SendFile(false);
        }

        // ---------------- watching the file ----------------

        private void Watch()
        {
            if (watcher != null) { watcher.EnableRaisingEvents = false; watcher.Dispose(); }
            watcher = new FileSystemWatcher(Path.GetDirectoryName(xmlPath))
            {
                // Watch the whole folder: many editors save by writing a temporary file and renaming it,
                // and figure images may change too.
                NotifyFilter = NotifyFilters.LastWrite | NotifyFilters.FileName | NotifyFilters.Size,
                IncludeSubdirectories = false,
            };
            FileSystemEventHandler changed = (s, e) => OnFolderChange(e.FullPath);
            watcher.Changed += changed;
            watcher.Created += changed;
            watcher.Renamed += (s, e) => OnFolderChange(e.FullPath);
            watcher.Deleted += (s, e) =>
            {
                if (SamePath(e.FullPath, xmlPath)) BeginInvoke((Action)(() => { debounce.Stop(); debounce.Start(); }));
            };
            watcher.EnableRaisingEvents = true;
        }

        private void OnFolderChange(string path)
        {
            bool isXml = SamePath(path, xmlPath);
            bool isImage = ImageExtensions.Contains(Path.GetExtension(path).ToLowerInvariant());
            if (!isXml && !isImage) return;
            BeginInvoke((Action)(() =>
            {
                if (isImage) lock (pngCache) pngCache.Clear();
                pendingIsUpdate = true;
                debounce.Stop();
                debounce.Start(); // several events come for one save: send once, 250 ms after the last
            }));
        }

        private static bool SamePath(string a, string b)
        {
            return a != null && b != null && string.Equals(Path.GetFullPath(a), Path.GetFullPath(b), StringComparison.OrdinalIgnoreCase);
        }

        /// <summary>Reads the XML (retrying while the editor still has it open) and gives it to the page.</summary>
        private void SendFile(bool isUpdate)
        {
            if (!pageReady || xmlPath == null) return;
            if (!File.Exists(xmlPath))
            {
                // A "save" that deletes and re-creates the file: try once more a moment later.
                if (isUpdate) { Task.Delay(500).ContinueWith(_ => BeginInvoke((Action)(() => { if (File.Exists(xmlPath)) SendFile(true); else Post("{\"type\":\"gone\"}"); }))); }
                else Post("{\"type\":\"gone\"}");
                return;
            }
            string text = null;
            for (int i = 0; i < 20 && text == null; i++)
            {
                try
                {
                    using (var fs = new FileStream(xmlPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                    using (var r = new StreamReader(fs, new UTF8Encoding(false), true))
                        text = r.ReadToEnd();
                }
                catch (IOException) { System.Threading.Thread.Sleep(100); }
                catch (UnauthorizedAccessException) { System.Threading.Thread.Sleep(100); }
            }
            if (text == null) return;
            Post("{\"type\":\"xml\",\"update\":" + (isUpdate ? "true" : "false") +
                 ",\"name\":" + Json(Path.GetFileName(xmlPath)) + ",\"path\":" + Json(xmlPath) + ",\"xml\":" + Json(text) + "}");
        }

        private void Post(string json)
        {
            try { web.CoreWebView2.PostWebMessageAsJson(json); } catch { }
        }

        private static string Json(string s)
        {
            var b = new StringBuilder(s.Length + 16);
            b.Append('"');
            foreach (var c in s)
            {
                switch (c)
                {
                    case '"': b.Append("\\\""); break;
                    case '\\': b.Append("\\\\"); break;
                    case '\n': b.Append("\\n"); break;
                    case '\r': b.Append("\\r"); break;
                    case '\t': b.Append("\\t"); break;
                    default:
                        if (c < 0x20 || c == '\u2028' || c == '\u2029') b.Append("\\u").Append(((int)c).ToString("x4"));
                        else b.Append(c);
                        break;
                }
            }
            return b.Append('"').ToString();
        }

        // ---------------- requests from the page ----------------

        private void OnResourceRequested(object sender, CoreWebView2WebResourceRequestedEventArgs e)
        {
            var core = web.CoreWebView2;
            var uri = e.Request.Uri;
            if (!IsLocal(uri))
            {
                e.Response = core.Environment.CreateWebResourceResponse(null, 403, "Blocked: offline program", "");
                return;
            }
            if (!IsHost(uri, FilesHost)) return; // app.preview.local: WebView2 serves the web folder

            var file = FindImage(new Uri(uri));
            if (file == null)
            {
                e.Response = core.Environment.CreateWebResourceResponse(null, 404, "Not found", "");
                return;
            }
            var deferral = e.GetDeferral();
            Task.Run(() =>
            {
                byte[] bytes = null; string type = null;
                try { bytes = ImageBytes(file, out type); } catch { }
                BeginInvoke((Action)(() =>
                {
                    try
                    {
                        e.Response = bytes == null
                            ? core.Environment.CreateWebResourceResponse(null, 415, "Cannot read image", "")
                            : core.Environment.CreateWebResourceResponse(new MemoryStream(bytes), 200, "OK",
                                "Content-Type: " + type + "\r\nCache-Control: no-store");
                    }
                    finally { deferral.Complete(); }
                }));
            });
        }

        /// <summary>
        /// The image the XML names (xlink:href), looked for in the XML's folder: first the exact name,
        /// then the same name with another image extension (g001.tif -> g001.png), also one folder down.
        /// Only files inside the XML's folder are ever served.
        /// </summary>
        private string FindImage(Uri u)
        {
            if (xmlPath == null) return null;
            var root = Path.GetFullPath(Path.GetDirectoryName(xmlPath)).TrimEnd('\\') + "\\";
            string rel;
            try { rel = Uri.UnescapeDataString(u.AbsolutePath.TrimStart('/')).Replace('/', '\\'); } catch { return null; }
            if (rel.Length == 0) return null;
            string full;
            try { full = Path.GetFullPath(Path.Combine(root, rel)); } catch { return null; }
            if (!full.StartsWith(root, StringComparison.OrdinalIgnoreCase)) return null;
            if (File.Exists(full) && ImageExtensions.Contains(Path.GetExtension(full).ToLowerInvariant())) return full;

            var stem = Path.GetFileNameWithoutExtension(full);
            var dirs = new List<string> { Path.GetDirectoryName(full) };
            try { if (Directory.Exists(root)) dirs.AddRange(Directory.GetDirectories(root)); } catch { }
            foreach (var d in dirs.Distinct(StringComparer.OrdinalIgnoreCase))
                foreach (var ext in ImageExtensions)
                {
                    var f = Path.Combine(d, stem + ext);
                    if (File.Exists(f)) return f;
                }
            return null;
        }

        private byte[] ImageBytes(string file, out string type)
        {
            var ext = Path.GetExtension(file).ToLowerInvariant();
            if (ext == ".tif" || ext == ".tiff" || ext == ".bmp")
            {
                type = "image/png";
                var key = file + "|" + File.GetLastWriteTimeUtc(file).Ticks;
                lock (pngCache) { byte[] hit; if (pngCache.TryGetValue(key, out hit)) return hit; }
                byte[] png;
                using (var src = new MemoryStream(File.ReadAllBytes(file)))
                using (var img = Image.FromStream(src))
                {
                    // first page only; very large scans are shrunk so the page stays quick
                    const int max = 2400;
                    var scale = Math.Min(1.0, (double)max / Math.Max(img.Width, img.Height));
                    using (var bmp = new Bitmap(Math.Max(1, (int)(img.Width * scale)), Math.Max(1, (int)(img.Height * scale))))
                    {
                        using (var g = Graphics.FromImage(bmp))
                        {
                            g.Clear(Color.White);
                            g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                            g.DrawImage(img, 0, 0, bmp.Width, bmp.Height);
                        }
                        using (var outS = new MemoryStream()) { bmp.Save(outS, ImageFormat.Png); png = outS.ToArray(); }
                    }
                }
                lock (pngCache) pngCache[key] = png;
                return png;
            }
            switch (ext)
            {
                case ".png": type = "image/png"; break;
                case ".gif": type = "image/gif"; break;
                case ".svg": type = "image/svg+xml"; break;
                case ".webp": type = "image/webp"; break;
                default: type = "image/jpeg"; break;
            }
            return File.ReadAllBytes(file);
        }

        private void Fail(string message)
        {
            Controls.Clear();
            Controls.Add(new Label
            {
                Text = message,
                Dock = DockStyle.Fill,
                Padding = new Padding(24),
                Font = new Font("Segoe UI", 11f),
            });
        }
    }
}
