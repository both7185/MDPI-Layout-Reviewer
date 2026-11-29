using System;
using System.Collections.Generic;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Office.Tools;
using Office = Microsoft.Office.Core;

namespace MdpiReviewerAddIn
{
    public partial class ThisAddIn
    {
        // Word gives every document window its own task pane.
        private readonly List<CustomTaskPane> panes = new List<CustomTaskPane>();

        private void ThisAddIn_Startup(object sender, EventArgs e)
        {
            // Ribbon callbacks can run without a WinForms context; async code in the pane needs one
            // so that it returns to Word's UI thread.
            if (!(SynchronizationContext.Current is WindowsFormsSynchronizationContext))
                SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());
            AddInPaths.ClearInbox();
        }

        private void ThisAddIn_Shutdown(object sender, EventArgs e)
        {
            AddInPaths.ClearInbox();
        }

        protected override Office.IRibbonExtensibility CreateRibbonExtensibilityObject()
        {
            return new ReviewerRibbon();
        }

        /// <summary>Ribbon "Open reviewer": shows or hides the pane of the current window.</summary>
        internal void TogglePane()
        {
            if (!HasDocument()) return;
            var pane = PaneForActiveWindow();
            pane.Visible = !pane.Visible;
        }

        /// <summary>Ribbon "Check this document": opens the pane and loads the active document into it.</summary>
        internal async void CheckActiveDocument()
        {
            if (!HasDocument()) return;
            var pane = PaneForActiveWindow();
            pane.Visible = true;
            await ((ReviewerPane)pane.Control).CheckDocumentAsync(Application.ActiveDocument);
        }

        private bool HasDocument()
        {
            if (Application.Documents.Count > 0) return true;
            MessageBox.Show("Open a Word manuscript (.docx) first.", ReviewerPane.Title,
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            return false;
        }

        private CustomTaskPane PaneForActiveWindow()
        {
            var window = Application.ActiveWindow;
            CustomTaskPane found = null;
            foreach (var p in panes.ToArray())
            {
                object w;
                try { w = p.Window; }
                catch { panes.Remove(p); continue; }   // its window was closed
                if (w == window) found = p;
            }
            if (found != null) return found;

            var pane = CustomTaskPanes.Add(new ReviewerPane(), ReviewerPane.Title, window);
            pane.DockPosition = Office.MsoCTPDockPosition.msoCTPDockPositionRight;
            pane.Width = 720;
            panes.Add(pane);
            return pane;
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
