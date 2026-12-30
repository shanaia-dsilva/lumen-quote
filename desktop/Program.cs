// Ida Lume desktop app (formerly CO2 Cultist)
// Copyright (c) 2026 IDA. All rights reserved.
//
// A Windows host for the SaaS workspace using Microsoft Edge WebView2.
// Its profile lives separately from the legacy offline edition.
// Build with build.ps1 (needs only the .NET Framework compiler that ships with Windows).

using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Ida Lume")]
[assembly: AssemblyDescription("CO2 laser quoting, jobs and invoicing")]
[assembly: AssemblyProduct("Ida Lume")]
[assembly: AssemblyCompany("IDA")]
[assembly: AssemblyCopyright("© 2026 IDA. All rights reserved.")]
[assembly: AssemblyVersion(LumenRelease.Version)]
[assembly: AssemblyFileVersion(LumenRelease.Version)]

static class Program
{
    public const string AppName = "Ida Lume";
    public static readonly Uri Service = new Uri(LumenRelease.Origin);
    public static bool IsService(string value)
    {
        Uri uri;
        return Uri.TryCreate(value, UriKind.Absolute, out uri) &&
            uri.GetLeftPart(UriPartial.Authority) == Service.GetLeftPart(UriPartial.Authority);
    }
    public static bool IsWorkbench(string value)
    {
        if (!IsService(value)) return false;
        var path = new Uri(value).AbsolutePath;
        return path == "/app" || path == "/preview";
    }
    public static readonly string Root = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lumen Quote SaaS");
    public static string Bin;

    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);

    [STAThread]
    static void Main()
    {
        // One window only, so two copies never overwrite each other's data.
        bool first;
        using (var mutex = new Mutex(true, "LumenQuoteSaaS.SingleInstance", out first))
        {
            if (!first) { FocusOther(); return; }

            Bin = Path.Combine(Root, "bin", Assembly.GetExecutingAssembly().GetName().Version.ToString());
            Directory.CreateDirectory(Bin);
            foreach (var n in new[] { "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll" })
                Extract(n, Path.Combine(Bin, n));

            AppDomain.CurrentDomain.AssemblyResolve += delegate (object s, ResolveEventArgs e)
            {
                var p = Path.Combine(Bin, new AssemblyName(e.Name).Name + ".dll");
                return File.Exists(p) ? Assembly.LoadFrom(p) : null;
            };

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Run();
        }
    }

    // Kept separate so WebView2 types load only after AssemblyResolve is hooked up.
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run() { Application.Run(new MainForm()); }

    public static void Extract(string resource, string path)
    {
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(resource))
        {
            using (var f = File.Create(path)) s.CopyTo(f);
        }
    }

    static void FocusOther()
    {
        var me = Process.GetCurrentProcess();
        foreach (var p in Process.GetProcessesByName(me.ProcessName))
        {
            if (p.Id == me.Id || p.MainWindowHandle == IntPtr.Zero) continue;
            if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9);
            SetForegroundWindow(p.MainWindowHandle);
            return;
        }
    }

    public static void OpenExternal(string url)
    {
        if (url != null && (url.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || url.StartsWith("mailto:", StringComparison.OrdinalIgnoreCase)))
            try { Process.Start(url); } catch { }
    }
}

class MainForm : Form
{
    readonly WebView2 web = new WebView2();
    readonly string boundsFile = Path.Combine(Program.Root, "window.txt");
    bool flushed;
    CoreWebView2Environment env;
    readonly string pdfDirFile = Path.Combine(Program.Root, "pdf-folder.txt");
    readonly string backupDirFile = Path.Combine(Program.Root, "backup-folder.txt");
    TaskCompletionSource<bool> autoBackup;

    public MainForm()
    {
        Text = Program.AppName;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        MinimumSize = new Size(900, 600);
        BackColor = Color.FromArgb(0xf3, 0xf5, 0xf8);
        LoadBounds();
        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = BackColor;
        Controls.Add(web);
        Resize += delegate { FitZoom(); };
        Load += async delegate { await Init(); };
        FormClosing += OnClosing;
    }

    async Task Init()
    {
        try
        {
            CoreWebView2Environment.SetLoaderDllFolderPath(Program.Bin);
            env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Root, "WebView2"), null);
            await web.EnsureCoreWebView2Async(env);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            if (MessageBox.Show(this,
                    "Ida Lume needs the Microsoft Edge WebView2 Runtime, which is missing on this computer.\n\nOpen the Microsoft download page now?",
                    Program.AppName, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes)
                Program.OpenExternal("https://developer.microsoft.com/microsoft-edge/webview2/");
            flushed = true; Close(); return;
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "Ida Lume could not start:\n\n" + ex.Message, Program.AppName,
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            flushed = true; Close(); return;
        }

        var cw = web.CoreWebView2;
        cw.Settings.AreHostObjectsAllowed = false;
        cw.PermissionRequested += delegate (object s, CoreWebView2PermissionRequestedEventArgs a)
        {
            a.State = CoreWebView2PermissionState.Deny;
        };
        cw.Settings.AreDevToolsEnabled = false;
        cw.Settings.IsStatusBarEnabled = false;
        cw.Settings.IsPasswordAutosaveEnabled = false;
        cw.Settings.IsGeneralAutofillEnabled = false;
        // The window sets the zoom (FitZoom), so Ctrl+wheel and Ctrl+plus/minus don't fight it.
        cw.Settings.IsZoomControlEnabled = false;
        cw.NavigationCompleted += delegate { FitZoom(); };
        FitZoom();

        cw.NewWindowRequested += delegate (object s, CoreWebView2NewWindowRequestedEventArgs a)
        {
            a.Handled = true; Program.OpenExternal(a.Uri);
        };
        cw.NavigationStarting += delegate (object s, CoreWebView2NavigationStartingEventArgs a)
        {
            if (Program.IsService(a.Uri)) return;
            a.Cancel = true; Program.OpenExternal(a.Uri);
        };
        cw.FrameNavigationStarting += delegate (object s, CoreWebView2NavigationStartingEventArgs a)
        {
            if (Program.IsWorkbench(cw.Source) && (a.Uri == "about:blank" ||
                a.Uri.StartsWith("blob:" + Program.Service.GetLeftPart(UriPartial.Authority) + "/", StringComparison.Ordinal))) return;
            a.Cancel = true;
        };
        cw.DownloadStarting += OnDownload;
        cw.ScriptDialogOpening += OnDialog;
        cw.WebMessageReceived += OnMessage;

        cw.Navigate(new Uri(Program.Service, "/app").AbsoluteUri);
    }

    // Exports (Excel report, backups) ask where to save instead of dropping into Downloads.
    void OnDownload(object sender, CoreWebView2DownloadStartingEventArgs a)
    {
        var d = a.GetDeferral();
        BeginInvoke(new Action(delegate
        {
            try
            {
                var name = Path.GetFileName(a.ResultFilePath);
                var ext = Path.GetExtension(name).TrimStart('.').ToLowerInvariant();
                using (var dlg = new SaveFileDialog())
                {
                    dlg.FileName = name;
                    dlg.Filter = ext == "xlsx" ? "Excel workbook (*.xlsx)|*.xlsx"
                               : ext == "json" ? "Ida Lume backup (*.json)|*.json"
                               : ext == "" ? "All files (*.*)|*.*"
                               : ext.ToUpperInvariant() + " file (*." + ext + ")|*." + ext + "|All files (*.*)|*.*";
                    dlg.OverwritePrompt = true;
                    if (dlg.ShowDialog(this) == DialogResult.OK) { a.ResultFilePath = dlg.FileName; a.Handled = true; }
                    else a.Cancel = true;
                }
            }
            finally { d.Complete(); }
        }));
    }

    // Messages from the page:
    //   "pdf|<file name>"  write the printed quote as an A4 PDF into the PDF folder, then open it.
    //                      Answers "pdf-done|<path>" or "pdf-error|<reason>" so the page can mark the quote complete.
    //   "pdfdir?"          answers "pdfdir|<folder>"
    //   "pdfdir-pick"      lets the person choose another folder; "pdfdir-reset" goes back to Downloads
    //   "pdfdir-open"      shows the folder in File Explorer
    //   "print"            opens the Windows print dialog for the document in the print preview
    //   "bkdir?", "bkdir-pick", "bkdir-reset", "bkdir-open"   the backup folder, like the PDF folder
    //   "backup|<json>"    writes a backup file there; answers "backup-done|<path>" or "backup-error|<reason>"
    //   "autobackup|<json>" the backup made when the window closes
    async void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs a)
    {
        if (!Program.IsWorkbench(a.Source) || !Program.IsWorkbench(web.CoreWebView2.Source)) return;
        string msg;
        try { msg = a.TryGetWebMessageAsString(); } catch { return; }
        if (msg == null || msg.Length > 8 * 1024 * 1024) return;
        var cw = web.CoreWebView2;
        // Print… in the app's print preview: the small Windows print dialog, with its own Cancel, not a full-window screen.
        if (msg == "print") { try { cw.ShowPrintUI(CoreWebView2PrintDialogKind.System); } catch { } return; }
        if (msg == "pdfdir?") { cw.PostWebMessageAsString("pdfdir|" + PdfDir()); return; }
        if (msg == "pdfdir-pick")
        {
            string d;
            if (PickDir("Choose the folder where quote PDFs are saved.", PdfDir(), out d)) SetPdfDir(d);
            cw.PostWebMessageAsString("pdfdir|" + PdfDir()); return;
        }
        if (msg == "pdfdir-reset") { SetPdfDir(null); cw.PostWebMessageAsString("pdfdir|" + PdfDir()); return; }
        if (msg == "pdfdir-open") { OpenDir(PdfDir()); return; }
        if (msg == "bkdir?") { cw.PostWebMessageAsString("bkdir|" + BackupDir()); return; }
        if (msg == "bkdir-pick")
        {
            string d;
            if (PickDir("Choose the folder where Ida Lume backups are saved. A USB drive or a cloud-synced folder (OneDrive, Dropbox) keeps them safe if this computer fails.", BackupDir(), out d)) WriteDir(backupDirFile, d);
            cw.PostWebMessageAsString("bkdir|" + BackupDir()); return;
        }
        if (msg == "bkdir-reset") { WriteDir(backupDirFile, null); cw.PostWebMessageAsString("bkdir|" + BackupDir()); return; }
        if (msg == "bkdir-open") { OpenDir(BackupDir()); return; }
        if (msg.StartsWith("backup|") || msg.StartsWith("autobackup|"))
        {
            bool auto = msg.StartsWith("auto");
            try
            {
                var saved = WriteBackup(msg.Substring(msg.IndexOf('|') + 1), auto);
                if (!auto) cw.PostWebMessageAsString("backup-done|" + saved);
            }
            catch (Exception ex) { if (!auto) cw.PostWebMessageAsString("backup-error|" + ex.Message); }
            if (auto && autoBackup != null) autoBackup.TrySetResult(true);
            return;
        }
        if (!msg.StartsWith("pdf|")) return;
        string path;
        try
        {
            var dir = PdfDir();
            Directory.CreateDirectory(dir);
            path = FreePath(dir, msg.Substring(4));
        }
        catch (Exception ex) { cw.PostWebMessageAsString("pdf-error|The PDF folder can't be used (" + ex.Message + "). Choose another in Settings."); return; }
        try
        {
            var ps = env.CreatePrintSettings();
            ps.PageWidth = 8.27; ps.PageHeight = 11.69;   // A4, in inches
            // No margins: Windows paints them with the window colour. The page adds its own 14 mm margin in white.
            ps.MarginTop = ps.MarginBottom = ps.MarginLeft = ps.MarginRight = 0;
            ps.ShouldPrintBackgrounds = true;
            ps.ShouldPrintHeaderAndFooter = false;
            if (!await cw.PrintToPdfAsync(path, ps))
            {
                cw.PostWebMessageAsString("pdf-error|Windows could not write the file.");
                return;
            }
            cw.PostWebMessageAsString("pdf-done|" + path);
            try { Process.Start(path); } catch { }
        }
        catch (Exception ex) { cw.PostWebMessageAsString("pdf-error|" + ex.Message); }
    }

    // The PDF folder is kept in pdf-folder.txt next to the app's data; with none set it is the Downloads folder.
    // The backup folder works the same way (backup-folder.txt), defaulting to Documents\Lumen Quote Backups.
    string PdfDir() { return ReadDir(pdfDirFile) ?? Downloads(); }
    void SetPdfDir(string dir) { WriteDir(pdfDirFile, dir); }
    string BackupDir()
    {
        return ReadDir(backupDirFile) ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Lumen Quote Backups");
    }

    static string ReadDir(string file)
    {
        try
        {
            var d = File.ReadAllText(file).Trim();
            if (d.Length > 0 && Path.IsPathRooted(d) && Directory.Exists(Path.GetPathRoot(d))) return d;
        }
        catch { }
        return null;
    }

    static void WriteDir(string file, string dir)
    {
        try
        {
            if (dir == null) File.Delete(file);
            else { Directory.CreateDirectory(Program.Root); File.WriteAllText(file, dir); }
        }
        catch { }
    }

    bool PickDir(string description, string current, out string picked)
    {
        picked = null;
        using (var dlg = new FolderBrowserDialog())
        {
            dlg.Description = description;
            dlg.ShowNewFolderButton = true;
            dlg.SelectedPath = current;
            if (dlg.ShowDialog(this) == DialogResult.OK) picked = dlg.SelectedPath;
        }
        return picked != null;
    }

    static void OpenDir(string d)
    {
        try { Directory.CreateDirectory(d); Process.Start("explorer.exe", "\"" + d + "\""); } catch { }
    }

    // Writes one backup file. Automatic ones (made when the app closes) keep the newest 20 and remove older ones;
    // only files named "Lumen Quote auto-backup …" are ever removed.
    string WriteBackup(string json, bool auto)
    {
        var dir = BackupDir();
        Directory.CreateDirectory(dir);
        var stem = (auto ? "Lumen Quote auto-backup " : "Ida Lume backup ") + DateTime.Now.ToString("yyyy-MM-dd HHmm");
        var path = Path.Combine(dir, stem + ".json");
        for (int i = 2; File.Exists(path); i++) path = Path.Combine(dir, stem + " (" + i + ").json");
        File.WriteAllText(path, json, new System.Text.UTF8Encoding(false));
        if (auto)
            try
            {
                var old = Directory.GetFiles(dir, "Lumen Quote auto-backup *.json");
                Array.Sort(old, (x, y) => File.GetLastWriteTimeUtc(y).CompareTo(File.GetLastWriteTimeUtc(x)));
                for (int i = 20; i < old.Length; i++) File.Delete(old[i]);
            }
            catch { }
        return path;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    static extern int SHGetKnownFolderPath([MarshalAs(UnmanagedType.LPStruct)] Guid id, uint flags, IntPtr token, out string path);

    // Downloads has no Environment.SpecialFolder entry, so ask the shell (it follows a moved Downloads folder).
    static string Downloads()
    {
        string p;
        try { if (SHGetKnownFolderPath(new Guid("374DE290-123F-4565-9164-39C4925E467B"), 0, IntPtr.Zero, out p) == 0 && !string.IsNullOrEmpty(p)) return p; }
        catch { }
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
    }

    // Making the PDF again replaces the old one, unless that file is open (say in a PDF viewer):
    // then it is saved as "name (2).pdf", "name (3).pdf" and so on.
    static string FreePath(string dir, string name)
    {
        var stem = Path.GetFileNameWithoutExtension(name);
        for (int i = 1; ; i++)
        {
            var p = Path.Combine(dir, (i == 1 ? stem : stem + " (" + i + ")") + ".pdf");
            if (!File.Exists(p)) return p;
            try { using (new FileStream(p, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { } return p; }
            catch (IOException) { }
        }
    }

    // alert() and confirm() show as normal Windows message boxes titled with the app name.
    void OnDialog(object sender, CoreWebView2ScriptDialogOpeningEventArgs a)
    {
        var d = a.GetDeferral();
        BeginInvoke(new Action(delegate
        {
            try
            {
                switch (a.Kind)
                {
                    case CoreWebView2ScriptDialogKind.Alert:
                        MessageBox.Show(this, a.Message, Program.AppName, MessageBoxButtons.OK, MessageBoxIcon.Information);
                        a.Accept(); break;
                    case CoreWebView2ScriptDialogKind.Confirm:
                        if (MessageBox.Show(this, a.Message, Program.AppName, MessageBoxButtons.OKCancel,
                                MessageBoxIcon.Question) == DialogResult.OK) a.Accept();
                        break;
                    default:
                        a.Accept(); break;
                }
            }
            finally { d.Complete(); }
        }));
    }

    // Closing the window always asks first, so a click meant for a print screen's Cancel never closes the app.
    // Settings edits only count once saved, so ask about any that are still waiting; a document in the print
    // preview that was not printed or saved is named in the warning. Then the page's data is written out.
    async void OnClosing(object sender, FormClosingEventArgs e)
    {
        SaveBounds();
        if (flushed || web.CoreWebView2 == null || !Program.IsWorkbench(web.CoreWebView2.Source)) return;
        bool ask = e.CloseReason == CloseReason.UserClosing;
        e.Cancel = true;
        flushed = true;
        try
        {
            var state = ask ? await Script("typeof closeState==='function'?closeState():''") : null;
            if (state == "\"job\"" && ask)
            {
                MessageBox.Show(this, "Accept or cancel the job before closing Ida Lume.", Program.AppName,
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
                flushed = false;
                return;
            }
            if (state == "\"settings\"")
            {
                var r = MessageBox.Show(this, "Close Ida Lume?\n\nYou have settings changes that are not saved. Save them before closing?",
                    Program.AppName, MessageBoxButtons.YesNoCancel, MessageBoxIcon.Warning);
                if (r == DialogResult.Cancel) { flushed = false; return; }
                if (r == DialogResult.Yes) await Script("settingsCommit()");
            }
            else if (ask)
            {
                var text = state == "\"preview\""
                    ? "Close Ida Lume?\n\nThe document in the print preview has not been printed or saved as a PDF, and will be closed.\n\nIda Lume will try to finish saving your changes."
                    : "Close Ida Lume?\n\nIda Lume will try to finish saving your changes.";
                if (MessageBox.Show(this, text, Program.AppName, MessageBoxButtons.OKCancel,
                        state == "\"preview\"" ? MessageBoxIcon.Warning : MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.OK)
                { flushed = false; return; }
            }
            await Script("if(window.lumenCloud&&window.lumenCloud.closeSave) window.lumenCloud.closeSave();");
            bool pending = false;
            for (int i = 0; i < 24; i++)
            {
                var result = await Script("Boolean(window.lumenCloud&&window.lumenCloud.dirty)");
                pending = result != "false";
                if (!pending) break;
                await Task.Delay(500);
            }
            if (ask && pending && MessageBox.Show(this,
                "Some changes have not reached the server. Close anyway? Choose No to export an unsaved copy.",
                Program.AppName, MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes)
            {
                flushed = false; return;
            }
            // Automatic backup, if switched on in Settings: the page sends the data as an "autobackup|" message.
            autoBackup = new TaskCompletionSource<bool>();
            if (await Script("typeof autoBackupPost==='function'&&autoBackupPost()") == "true")
                await Task.WhenAny(autoBackup.Task, Task.Delay(5000));
        }
        catch { }
        Close();
    }

    // Runs page script, giving up after a moment if the page is busy (for example behind a print dialog).
    async Task<string> Script(string js)
    {
        var t = web.CoreWebView2.ExecuteScriptAsync(js);
        return await Task.WhenAny(t, Task.Delay(1500)) == t ? t.Result : null;
    }

    // The whole page scales with the window, keeping the layout's proportions. It was designed for a
    // 1440 × 900 window (zoom 1). A bigger window enlarges everything, and a smaller one shrinks it a little.
    // The smaller of the width and height ratios is used, so a wide but short window never pushes content off the bottom.
    const double DesignW = 1440, DesignH = 900, MinZoom = 0.85, MaxZoom = 2.0;
    void FitZoom()
    {
        if (web.CoreWebView2 == null || WindowState == FormWindowState.Minimized) return;
        var c = ClientSize;
        if (c.Width <= 0 || c.Height <= 0) return;
        double dpi = 96;
        try { using (var g = CreateGraphics()) dpi = g.DpiX; } catch { }
        double w = c.Width * 96.0 / dpi, h = c.Height * 96.0 / dpi;
        var z = Math.Max(MinZoom, Math.Min(MaxZoom, Math.Min(w / DesignW, h / DesignH)));
        z = Math.Round(z, 2);
        if (Math.Abs(web.ZoomFactor - z) > 0.005) web.ZoomFactor = z;
    }

    void LoadBounds()
    {
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1440, 900);
        try
        {
            var p = File.ReadAllText(boundsFile).Split(',');
            var r = new Rectangle(int.Parse(p[0]), int.Parse(p[1]), int.Parse(p[2]), int.Parse(p[3]));
            if (Screen.FromRectangle(r).WorkingArea.IntersectsWith(r) && r.Width >= 900 && r.Height >= 600)
            {
                StartPosition = FormStartPosition.Manual;
                Bounds = r;
            }
            if (p.Length > 4 && p[4] == "max") WindowState = FormWindowState.Maximized;
        }
        catch { }
    }

    void SaveBounds()
    {
        try
        {
            var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            Directory.CreateDirectory(Program.Root);
            File.WriteAllText(boundsFile, r.X + "," + r.Y + "," + r.Width + "," + r.Height + "," +
                (WindowState == FormWindowState.Maximized ? "max" : "normal"));
        }
        catch { }
    }
}
