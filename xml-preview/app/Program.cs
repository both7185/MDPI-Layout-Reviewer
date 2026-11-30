using System;
using System.Windows.Forms;

namespace XmlPreview
{
    internal static class Program
    {
        /// <summary>XmlPreview.exe [file.xml]</summary>
        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm(args.Length > 0 ? args[0] : null));
        }
    }
}
