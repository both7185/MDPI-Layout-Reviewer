using System;
using System.IO;
using Microsoft.Web.WebView2.Core;

namespace MdpiReviewerAddIn
{
    /// <summary>Folders the add-in uses.</summary>
    internal static class AddInPaths
    {
        /// <summary>
        /// The folder the add-in was installed in. VSTO may run a shadow copy of the DLL from a cache,
        /// so Assembly.Location is not it; CodeBase is the original file.
        /// </summary>
        public static readonly string AddInFolder =
            Path.GetDirectoryName(new Uri(typeof(AddInPaths).Assembly.CodeBase).LocalPath);

        /// <summary>The reviewer page, built from the repository's src/ by the project build.</summary>
        public static string WebFolder { get { return Path.Combine(AddInFolder, "web"); } }

        /// <summary>%LOCALAPPDATA%\MDPILayoutReviewer: per-user data, never synced or uploaded.</summary>
        public static readonly string DataFolder = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MDPILayoutReviewer");

        /// <summary>WebView2's own profile. It must be writable, so it cannot sit next to WINWORD.EXE.</summary>
        public static string WebViewData { get { return Path.Combine(DataFolder, "WebView2"); } }

        /// <summary>
        /// The copy of the document being checked, served to the page as https://inbox.reviewer.local/.
        /// Emptied as soon as the page has read it, and when Word starts and closes.
        /// </summary>
        public static string Inbox
        {
            get { var d = Path.Combine(DataFolder, "inbox"); Directory.CreateDirectory(d); return d; }
        }

        public static void ClearInbox()
        {
            try
            {
                var d = Path.Combine(DataFolder, "inbox");
                if (!Directory.Exists(d)) return;
                foreach (var f in Directory.GetFiles(d))
                    try { File.Delete(f); } catch { /* still open: removed next time */ }
            }
            catch { }
        }

        private static bool loaderSet;

        /// <summary>
        /// Points WebView2 at WebView2Loader.dll in the install folder (the shadow-copied managed DLL
        /// would otherwise look for it in VSTO's cache and fail). Must run before any other WebView2 call.
        /// </summary>
        public static void UseLoaderFromAddInFolder()
        {
            if (loaderSet) return;
            loaderSet = true;
            var arch = Environment.Is64BitProcess ? "x64" : "x86";
            var candidates = new[]
            {
                Path.Combine(AddInFolder, "runtimes", "win-" + arch, "native"),
                Path.Combine(AddInFolder, arch),
                AddInFolder,
            };
            foreach (var d in candidates)
            {
                if (File.Exists(Path.Combine(d, "WebView2Loader.dll")))
                {
                    CoreWebView2Environment.SetLoaderDllFolderPath(d);
                    return;
                }
            }
        }
    }
}
