using System.Runtime.InteropServices;
using Office = Microsoft.Office.Core;

namespace MdpiReviewerAddIn
{
    /// <summary>An "MDPI" tab on Word's ribbon with two buttons.</summary>
    [ComVisible(true)]
    public class ReviewerRibbon : Office.IRibbonExtensibility
    {
        private const string Xml = @"<?xml version=""1.0"" encoding=""UTF-8""?>
<customUI xmlns=""http://schemas.microsoft.com/office/2009/07/customui"">
  <ribbon>
    <tabs>
      <tab id=""MdpiReviewerTab"" label=""MDPI"">
        <group id=""MdpiReviewerGroup"" label=""Layout Reviewer"">
          <button id=""MdpiCheckDocument"" label=""Check this document"" size=""large""
                  imageMso=""FileDocumentInspect"" onAction=""OnCheck""
                  screentip=""Check this document""
                  supertip=""Loads the open .docx into the reviewer. Nothing leaves this computer."" />
          <button id=""MdpiTogglePane"" label=""Show / hide reviewer"" size=""large""
                  imageMso=""WindowNew"" onAction=""OnTogglePane""
                  supertip=""Shows the reviewer for Layout check and Content compare (pick files yourself)."" />
        </group>
      </tab>
    </tabs>
  </ribbon>
</customUI>";

        public string GetCustomUI(string ribbonID) { return Xml; }

        public void OnCheck(Office.IRibbonControl control) { Globals.ThisAddIn.CheckActiveDocument(); }

        public void OnTogglePane(Office.IRibbonControl control) { Globals.ThisAddIn.TogglePane(); }
    }
}
