using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Office.Tools;
using Office = Microsoft.Office.Core;
using Word = Microsoft.Office.Interop.Word;

namespace MdpiReviewerAddIn
{
    public partial class ThisAddIn
    {
        // Word gives every document window its own task pane (and its own results).
        private readonly List<CustomTaskPane> panes = new List<CustomTaskPane>();
        private ReviewerRibbon ribbon;

        // Ribbon options (same defaults as the page).
        internal bool PartMain = true, PartRef = true, PartDoc = true;
        internal static readonly string[] CompareModes = { "main", "ref", "xml", "pdf" };
        internal int CompareMode; // index into CompareModes

        private void ThisAddIn_Startup(object sender, EventArgs e)
        {
            // Ribbon callbacks can run without a WinForms context; async code in the pane needs one
            // so that it returns to Word's UI thread.
            EnsureUiContext();
            AddInPaths.ClearInbox();
            // The ribbon shows the state of the active window's pane.
            Application.WindowActivate += (d, w) => RefreshRibbon();
            Application.DocumentChange += RefreshRibbon;
        }

        private void ThisAddIn_Shutdown(object sender, EventArgs e)
        {
            AddInPaths.ClearInbox();
        }

        protected override Office.IRibbonExtensibility CreateRibbonExtensibilityObject()
        {
            ribbon = new ReviewerRibbon();
            return ribbon;
        }

        internal void RefreshRibbon() { if (ribbon != null) ribbon.Refresh(); }

        // ---- Layout check ----

        /// <summary>Ribbon "Check this document": checks the open .docx with the chosen parts.</summary>
        internal async void CheckActiveDocument()
        {
            EnsureUiContext();
            if (!HasDocument() || !HasPart()) return;
            var path = ReviewerPane.ReadableDocxPath(Application.ActiveDocument);
            if (path == null) return;
            var pane = ShowPane();
            await pane.CheckAsync(path, PartMain, PartRef, PartDoc, true);
        }

        /// <summary>Ribbon "Check XML file...": picks an .xml file and checks it.</summary>
        internal async void CheckXmlFile()
        {
            if (!HasDocument()) return;
            var path = PickFile("Choose the XML file to check", "XML file (*.xml)|*.xml");
            if (path == null) return;
            EnsureUiContext();
            var pane = ShowPane();
            await pane.CheckAsync(path, PartMain, PartRef, PartDoc, false);
        }

        // ---- Content compare ----

        /// <summary>
        /// Ribbon "Compare with...". Main text / References: the open document is Done and the
        /// user picks the Original .docx. XML to Word: the open document is the Word file and the
        /// user picks the .xml. XML to PDF: the open document is not used; the user picks the PDF
        /// (the correct file) and then the .xml.
        /// </summary>
        internal async void CompareActiveDocument()
        {
            if (!HasDocument()) return;
            var mode = CompareModes[CompareMode];
            if (mode == "pdf")
            {
                var pdf = PickFile("Step 1 of 2: choose the PDF file (the correct file)", "PDF file (*.pdf)|*.pdf");
                if (pdf == null) return;
                var xml = PickFile("Step 2 of 2: choose the XML file to compare with " + Path.GetFileName(pdf), "XML file (*.xml)|*.xml", Path.GetDirectoryName(pdf));
                if (xml == null) return;
                EnsureUiContext();
                await ShowPane().CompareAsync(mode, pdf, xml, xml);
                return;
            }
            var doc = ReviewerPane.ReadableDocxPath(Application.ActiveDocument);
            if (doc == null) return;
            string other;
            if (mode == "xml")
            {
                other = PickFile("Choose the XML file to compare with this Word document", "XML file (*.xml)|*.xml");
                if (other == null) return;
                EnsureUiContext();
                await ShowPane().CompareAsync(mode, doc, other, doc);
            }
            else
            {
                other = PickFile("Choose the Original file (the manuscript before layout)", "Word document (*.docx)|*.docx");
                if (other == null) return;
                if (string.Equals(Path.GetFullPath(other), Path.GetFullPath(doc), StringComparison.OrdinalIgnoreCase))
                {
                    ReviewerPane.Info("That is the open document. Choose the Original file (before layout).");
                    return;
                }
                EnsureUiContext();
                await ShowPane().CompareAsync(mode, other, doc, doc);
            }
        }

        // ---- View ----

        /// <summary>Ribbon "Results pane": shows or hides the pane of the current window.</summary>
        internal void SetPaneVisible(bool visible)
        {
            if (!HasDocument()) { RefreshRibbon(); return; }
            PaneForActiveWindow().Visible = visible;
        }

        internal bool PaneVisible
        {
            get { var p = ActiveTaskPane(); try { return p != null && p.Visible; } catch { return false; } }
        }

        /// <summary>The reviewer of the active window, or null if it has none yet.</summary>
        internal ReviewerPane ActivePane()
        {
            var p = ActiveTaskPane();
            return p == null ? null : (ReviewerPane)p.Control;
        }

        // ---- helpers ----

        /// <summary>
        /// Ribbon callbacks, and code after a modal dialog, can run on Word's UI thread with no
        /// SynchronizationContext; async code then resumes on a worker thread. Put one back.
        /// </summary>
        internal static void EnsureUiContext()
        {
            if (!(SynchronizationContext.Current is WindowsFormsSynchronizationContext))
                SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());
        }

        private ReviewerPane ShowPane()
        {
            var pane = PaneForActiveWindow();
            pane.Visible = true;
            return (ReviewerPane)pane.Control;
        }

        private bool HasDocument()
        {
            if (Application.Documents.Count > 0) return true;
            ReviewerPane.Info("Open a Word manuscript (.docx) first.");
            return false;
        }

        private bool HasPart()
        {
            if (PartMain || PartRef || PartDoc) return true;
            ReviewerPane.Info("Tick at least one part to check (Main text, References or Whole document) on the MDPI tab.");
            return false;
        }

        /// <summary>Open-file dialog; starts in startDir, else the open document's folder.</summary>
        private string PickFile(string title, string filter, string startDir = null)
        {
            string dir = startDir;
            if (string.IsNullOrEmpty(dir)) { try { dir = Application.ActiveDocument.Path; } catch { } }
            using (var dlg = new OpenFileDialog
            {
                Title = title,
                Filter = filter,
                CheckFileExists = true,
                Multiselect = false,
                InitialDirectory = string.IsNullOrEmpty(dir) || dir.StartsWith("http", StringComparison.OrdinalIgnoreCase)
                    ? Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments) : dir,
            })
            {
                return dlg.ShowDialog(new WordWindow(Application)) == DialogResult.OK ? dlg.FileName : null;
            }
        }

        private CustomTaskPane ActiveTaskPane()
        {
            object window;
            try { if (Application.Documents.Count == 0) return null; window = Application.ActiveWindow; }
            catch { return null; }
            foreach (var p in panes.ToArray())
            {
                object w;
                try { w = p.Window; }
                catch { panes.Remove(p); continue; }   // its window was closed
                if (w == window) return p;
            }
            return null;
        }

        private CustomTaskPane PaneForActiveWindow()
        {
            var found = ActiveTaskPane();
            if (found != null) return found;

            var control = new ReviewerPane();
            var pane = CustomTaskPanes.Add(control, ReviewerPane.Title, Application.ActiveWindow);
            pane.DockPosition = Office.MsoCTPDockPosition.msoCTPDockPositionRight;
            pane.Width = 560;
            pane.VisibleChanged += (s, e) => RefreshRibbon();
            control.StateChanged += (s, e) => RefreshRibbon();
            panes.Add(pane);
            return pane;
        }

        /// <summary>Word's window as the owner of a dialog, so the dialog opens in front of Word.</summary>
        private sealed class WordWindow : IWin32Window
        {
            private readonly IntPtr handle;
            public WordWindow(Word.Application app)
            {
                try { handle = new IntPtr(app.ActiveWindow.Hwnd); } catch { handle = IntPtr.Zero; }
            }
            public IntPtr Handle { get { return handle; } }
        }

        #region VSTO generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InternalStartup()
        {
            this.Startup += new System.EventHandler(ThisAddIn_Startup);
            this.Shutdown += new System.EventHandler(ThisAddIn_Shutdown);
        }

        #endregion
    }
}
