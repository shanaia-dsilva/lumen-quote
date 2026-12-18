// Ida Lume installer
// Copyright (c) 2026 IDA. All rights reserved.
//
// One file that carries the Ida Lume desktop app. Installs for the current Windows user only
// (no administrator rights), with Start menu and desktop shortcuts,
// and an entry in Settings > Apps so it can be uninstalled. Run again to update.
// Saved quotes live in %LOCALAPPDATA%\CO2 Cultist and are never touched by install, update or uninstall.
// The installed copy of this file is "Uninstall.exe"; it uninstalls when run with /uninstall.

using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Ida Lume Setup")]
[assembly: AssemblyProduct("Ida Lume")]
[assembly: AssemblyCompany("IDA")]
[assembly: AssemblyCopyright("© 2026 IDA. All rights reserved.")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

static class Setup
{
    const string App = "Ida Lume";
    // Keep the install and executable names stable for in-place upgrades.
    const string InstalledName = "Lumen Quote SaaS";
    const string Version = LumenRelease.Version;
    const string Publisher = "IDA";
    const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\LumenQuoteSaaS";

    static readonly string Dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", InstalledName);
    static readonly string Exe = Path.Combine(Dir, InstalledName + ".exe");
    static readonly string Uninstaller = Path.Combine(Dir, "Uninstall.exe");
    static readonly string StartLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), App + ".lnk");
    static readonly string DesktopLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), App + ".lnk");

    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        bool quiet = Array.IndexOf(args, "/quiet") >= 0;
        try
        {
            if (Array.IndexOf(args, "/uninstall") >= 0) return Uninstall(quiet);
            return Install(quiet);
        }
        catch (Exception ex)
        {
            if (!quiet) MessageBox.Show(ex.Message, App + " Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    static int Install(bool quiet)
    {
        bool update = File.Exists(Exe);
        if (!quiet && MessageBox.Show(
                (update ? "Update " + App + " to version " + Version + "?\n\nYour quotes, jobs and settings are kept."
                        : "Install " + App + " " + Version + " for this Windows user?\n\nIt is added to the Start menu and the desktop. No administrator rights are needed.")
                + "\n\nCO2 laser quoting, jobs and invoicing.\n© 2026 IDA. All rights reserved.",
                App + " Setup", MessageBoxButtons.OKCancel, MessageBoxIcon.Information) != DialogResult.OK) return 2;

        if (!CloseRunning(quiet)) return 2;

        Directory.CreateDirectory(Dir);
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.exe"))
        using (var f = File.Create(Exe)) s.CopyTo(f);
        var me = Assembly.GetExecutingAssembly().Location;
        if (!string.Equals(Path.GetFullPath(me), Path.GetFullPath(Uninstaller), StringComparison.OrdinalIgnoreCase))
            File.Copy(me, Uninstaller, true);

        Shortcut(StartLink);
        Shortcut(DesktopLink);

        using (var k = Registry.CurrentUser.CreateSubKey(UninstallKey))
        {
            k.SetValue("DisplayName", App);
            k.SetValue("DisplayVersion", Version);
            k.SetValue("Publisher", Publisher);
            k.SetValue("DisplayIcon", Exe + ",0");
            k.SetValue("InstallLocation", Dir);
            k.SetValue("UninstallString", "\"" + Uninstaller + "\" /uninstall");
            k.SetValue("QuietUninstallString", "\"" + Uninstaller + "\" /uninstall /quiet");
            k.SetValue("EstimatedSize", (int)(new FileInfo(Exe).Length / 1024), RegistryValueKind.DWord);
            k.SetValue("NoModify", 1, RegistryValueKind.DWord);
            k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        }

        if (!quiet && MessageBox.Show(App + " is " + (update ? "updated" : "installed") + ".\n\nOpen it now?",
                App + " Setup", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
            Process.Start(Exe);
        return 0;
    }

    static int Uninstall(bool quiet)
    {
        if (!quiet && MessageBox.Show("Remove " + App + " from this computer?\n\nYour workshop records remain in your online account.",
                App, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK) return 2;
        if (!CloseRunning(quiet)) return 2;

        foreach (var l in new[] { StartLink, DesktopLink }) if (File.Exists(l)) File.Delete(l);
        Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);
        if (File.Exists(Exe)) File.Delete(Exe);

        // This program is running from the install folder, so a short-lived command removes it after it exits.
        Process.Start(new ProcessStartInfo("cmd.exe",
            "/c ping 127.0.0.1 -n 3 > nul & del /f /q \"" + Uninstaller + "\" & rmdir \"" + Dir + "\"")
            { CreateNoWindow = true, UseShellExecute = false });
        if (!quiet) MessageBox.Show(App + " has been removed.", App, MessageBoxButtons.OK, MessageBoxIcon.Information);
        return 0;
    }

    // The program file cannot be replaced or removed while it is open.
    static bool CloseRunning(bool quiet)
    {
        while (Process.GetProcessesByName(InstalledName).Length > 0)
        {
            if (quiet) return false;
            if (MessageBox.Show(App + " is open. Close it, then press Retry.", App + " Setup",
                    MessageBoxButtons.RetryCancel, MessageBoxIcon.Warning) != DialogResult.Retry) return false;
        }
        return true;
    }

    static void Shortcut(string path)
    {
        var shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        var lnk = shell.GetType().InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { path });
        var t = lnk.GetType();
        t.InvokeMember("TargetPath", BindingFlags.SetProperty, null, lnk, new object[] { Exe });
        t.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, lnk, new object[] { Dir });
        t.InvokeMember("IconLocation", BindingFlags.SetProperty, null, lnk, new object[] { Exe + ",0" });
        t.InvokeMember("Description", BindingFlags.SetProperty, null, lnk, new object[] { "CO2 laser quoting, jobs and invoicing" });
        t.InvokeMember("Save", BindingFlags.InvokeMethod, null, lnk, null);
        var oldPath = Path.Combine(Path.GetDirectoryName(path), InstalledName + ".lnk");
        if (File.Exists(oldPath))
        {
            var oldLink = shell.GetType().InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { oldPath });
            var oldTarget = oldLink.GetType().InvokeMember("TargetPath", BindingFlags.GetProperty, null, oldLink, null) as string;
            if (string.Equals(oldTarget, Exe, StringComparison.OrdinalIgnoreCase)) File.Delete(oldPath);
        }
    }
}
