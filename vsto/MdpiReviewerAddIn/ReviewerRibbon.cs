using System;
using System.Runtime.InteropServices;
using Office = Microsoft.Office.Core;

namespace MdpiReviewerAddIn
{
    /// <summary>
    /// The MDPI tab on Word's ribbon. It holds every control of the reviewer page (Layout check and
    /// Content compare); the task pane only shows the results.
    /// </summary>
    [ComVisible(true)]
    public class ReviewerRibbon : Office.IRibbonExtensibility
    {
        private const string Xml = @"<?xml version=""1.0"" encoding=""UTF-8""?>
<customUI xmlns=""http://schemas.microsoft.com/office/2009/07/customui"" onLoad=""OnLoad"">
  <ribbon>
    <tabs>
      <tab id=""MdpiReviewerTab"" label=""MDPI"">
        <group id=""MdpiLayoutCheck"" label=""Layout check"">
          <button id=""MdpiCheckDocument"" label=""Check this document"" size=""large""
                  imageMso=""FileDocumentInspect"" onAction=""OnCheckDocument"" getEnabled=""GetEnabled""
                  screentip=""Check this document""
                  supertip=""Checks the open .docx against The MDPI Layout Style Guide, for the parts ticked here. The results appear in the pane on the right. Nothing leaves this computer."" />
          <checkBox id=""MdpiPartMain"" label=""Main text"" getPressed=""GetPressed"" onAction=""OnPart""
                    supertip=""Front matter, headings, paragraphs, figures, tables, equations, citations, back matter"" />
          <checkBox id=""MdpiPartRef"" label=""References"" getPressed=""GetPressed"" onAction=""OnPart""
                    supertip=""Reference list, incl. Title Case, species names, superscript/subscript"" />
          <checkBox id=""MdpiPartDoc"" label=""Whole document"" getPressed=""GetPressed"" onAction=""OnPart""
                    supertip=""Paper size, margins, language, hyphenation"" />
        </group>
        <group id=""MdpiContentCompare"" label=""Content compare"">
          <dropDown id=""MdpiCompareMode"" label=""Compare"" getSelectedItemIndex=""GetModeIndex"" onAction=""OnMode""
                    sizeString=""XML to Word ...""
                    supertip=""Main text or References: the open document is the Done file (after layout). XML to Word: the open document is the Word file that the XML must match. XML to PDF: choose a PDF (the correct file) and an .xml; the open document is not used."">
            <item id=""MdpiModeMain"" label=""Main text"" />
            <item id=""MdpiModeRef"" label=""References"" />
            <item id=""MdpiModeXml"" label=""XML to Word"" />
            <item id=""MdpiModePdf"" label=""XML to PDF"" />
          </dropDown>
          <button id=""MdpiCompare"" getLabel=""GetLabel"" getSupertip=""GetSupertip"" size=""large""
                  imageMso=""ReviewCompareTwoVersions"" onAction=""OnCompare"" getEnabled=""GetEnabled"" />
        </group>
        <group id=""MdpiView"" label=""View"">
          <toggleButton id=""MdpiPane"" label=""Results pane"" size=""large"" imageMso=""WindowNew""
                        getPressed=""GetPressed"" onAction=""OnPane""
                        supertip=""Shows or hides the results of this window."" />
        </group>
        <group id=""MdpiXmlCheck"" label=""XML check"">
          <button id=""MdpiCheckXml"" label=""Check XML file..."" size=""large"" imageMso=""FileOpen""
                  onAction=""OnCheckXml"" getEnabled=""GetEnabled""
                  supertip=""Choose an .xml file and check it against the MDPI XML guideline. The results appear in the pane. The XML file is not changed."" />
        </group>
      </tab>
    </tabs>
  </ribbon>
</customUI>";

        private Office.IRibbonUI ui;

        private static ThisAddIn AddIn { get { return Globals.ThisAddIn; } }

        public string GetCustomUI(string ribbonID) { return Xml; }

        public void OnLoad(Office.IRibbonUI ribbonUI) { ui = ribbonUI; }

        /// <summary>Asks Word to read every get... callback again.</summary>
        internal void Refresh()
        {
            try { if (ui != null) ui.Invalidate(); } catch { }
        }

        // ---- state callbacks ----

        public bool GetEnabled(Office.IRibbonControl control)
        {
            var p = AddIn.ActivePane();
            return !(p != null && p.Busy);
        }

        public bool GetPressed(Office.IRibbonControl control)
        {
            switch (control.Id)
            {
                case "MdpiPartMain": return AddIn.PartMain;
                case "MdpiPartRef": return AddIn.PartRef;
                case "MdpiPartDoc": return AddIn.PartDoc;
                case "MdpiPane": return AddIn.PaneVisible;
                default: return false;
            }
        }

        public string GetLabel(Office.IRibbonControl control)
        {
            switch (control.Id)
            {
                case "MdpiCompare":
                    switch (ThisAddIn.CompareModes[AddIn.CompareMode])
                    {
                        case "xml": return "Compare with XML...";
                        case "pdf": return "Compare XML with PDF...";
                        default: return "Compare with Original...";
                    }
                default: return "";
            }
        }

        public string GetSupertip(Office.IRibbonControl control)
        {
            switch (ThisAddIn.CompareModes[AddIn.CompareMode])
            {
                case "xml": return "Choose the .xml file. It is compared with the open Word document, and the differences appear in the pane.";
                case "pdf": return "Choose the PDF file (the correct file), then the .xml file. The XML is compared with the PDF, and the differences appear in the pane. The report can be saved as .txt.";
                default: return "Choose the Original file (before layout). The open document is the Done file; content missing or changed in it appears in the pane.";
            }
        }

        public int GetModeIndex(Office.IRibbonControl control) { return AddIn.CompareMode; }

        // ---- actions ----

        public void OnCheckDocument(Office.IRibbonControl control) { AddIn.CheckActiveDocument(); }

        public void OnCheckXml(Office.IRibbonControl control) { AddIn.CheckXmlFile(); }

        public void OnPart(Office.IRibbonControl control, bool pressed)
        {
            switch (control.Id)
            {
                case "MdpiPartMain": AddIn.PartMain = pressed; break;
                case "MdpiPartRef": AddIn.PartRef = pressed; break;
                case "MdpiPartDoc": AddIn.PartDoc = pressed; break;
            }
        }

        public void OnMode(Office.IRibbonControl control, string selectedId, int selectedIndex)
        {
            if (selectedIndex >= 0 && selectedIndex < ThisAddIn.CompareModes.Length) AddIn.CompareMode = selectedIndex;
            Refresh();
        }

        public void OnCompare(Office.IRibbonControl control) { AddIn.CompareActiveDocument(); }

        public void OnPane(Office.IRibbonControl control, bool pressed) { AddIn.SetPaneVisible(pressed); }
    }
}
