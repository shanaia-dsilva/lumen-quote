param(
    [Parameter(Mandatory=$true)][string]$ServiceOrigin,
    [string]$Version = '1.0.0.0',
    [string]$SignTool = 'signtool.exe',
    [string]$SignerThumbprint,
    [switch]$Development
)

# Builds the Windows SaaS host and installer.
# Copyright (c) 2026 IDA. All rights reserved.
# The hosted workbench is deployed with the server.

$ErrorActionPreference = 'Stop'
$uri = [Uri]$ServiceOrigin
if (!$uri.IsAbsoluteUri -or $uri.AbsolutePath -ne '/' -or $uri.Query -or $uri.Fragment -or $uri.UserInfo) { throw 'Pass a service origin without a path.' }
if ($uri.Scheme -ne 'https' -and !($Development -and $uri.Scheme -eq 'http' -and $uri.IsLoopback)) { throw 'A production desktop build requires HTTPS.' }
if (!$Development -and !$SignerThumbprint) { throw 'A release requires a trusted signing certificate thumbprint.' }
if ($Version -notmatch '^\d{1,5}\.\d{1,5}\.\d{1,5}\.\d{1,5}$') { throw 'Use a four-part Windows version.' }

function Sign-Release([string]$Path) {
    if (!$SignerThumbprint) { return }
    & $SignTool sign /sha1 $SignerThumbprint /fd SHA256 /tr 'http://timestamp.digicert.com' /td SHA256 $Path
    if ($LASTEXITCODE) { throw "Code signing failed: $Path" }
    & $SignTool verify /pa /v $Path
    if ($LASTEXITCODE) { throw "Signature verification failed: $Path" }
}
$here = $PSScriptRoot
$lib  = Join-Path $here 'lib'
$dist = Join-Path $here 'dist'
$csc  = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
New-Item -ItemType Directory -Force $lib, $dist | Out-Null
$release = Join-Path $dist 'LumenRelease.cs'
$origin = $uri.GetLeftPart([UriPartial]::Authority)
@"
internal static class LumenRelease {
    public const string Origin = "$origin";
    public const string Version = "$Version";
}
"@ | Set-Content -LiteralPath $release -Encoding UTF8

# WebView2 libraries (Microsoft.Web.WebView2 from nuget.org), fetched once.
$need = 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll'
if (@($need | Where-Object { -not (Test-Path (Join-Path $lib $_)) }).Count) {
    $v = '1.0.4314.35'
    $tmp = Join-Path $here '_nuget'
    New-Item -ItemType Directory -Force $tmp | Out-Null
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$v/microsoft.web.webview2.$v.nupkg" -OutFile "$tmp\wv2.zip"
    Expand-Archive "$tmp\wv2.zip" "$tmp\pkg" -Force
    Copy-Item "$tmp\pkg\lib\net462\Microsoft.Web.WebView2.Core.dll", "$tmp\pkg\lib\net462\Microsoft.Web.WebView2.WinForms.dll", "$tmp\pkg\runtimes\win-x64\native\WebView2Loader.dll" $lib
    Remove-Item $tmp -Recurse -Force
}

# App icon: navy tile, "LQ" lettering, orange laser line. Delete app.ico to redraw it. PNG frames packed into an .ico.
$ico = Join-Path $here 'app.ico'
if (-not (Test-Path $ico)) {
    Add-Type -AssemblyName System.Drawing
    $frames = foreach ($n in 256, 64, 48, 32, 24, 16) {
        $bmp = New-Object System.Drawing.Bitmap $n, $n
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'
        $r = [single]($n * 0.2); $d = [single]($n - 1)
        $p = New-Object System.Drawing.Drawing2D.GraphicsPath
        $p.AddArc(0, 0, $r, $r, 180, 90); $p.AddArc($d - $r, 0, $r, $r, 270, 90)
        $p.AddArc($d - $r, $d - $r, $r, $r, 0, 90); $p.AddArc(0, $d - $r, $r, $r, 90, 90); $p.CloseFigure()
        $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(24, 33, 46))), $p)
        $laser = [System.Drawing.Color]::FromArgb(240, 138, 82)
        $pen = New-Object System.Drawing.Pen $laser, ([single][Math]::Max(1, $n * 0.06))
        $g.DrawLine($pen, [single]($n * 0.16), [single]($n * 0.80), [single]($n * 0.84), [single]($n * 0.80))
        $fmt = New-Object System.Drawing.StringFormat; $fmt.Alignment = 'Center'; $fmt.LineAlignment = 'Center'
        $font = New-Object System.Drawing.Font 'Segoe UI', ([single]($n * 0.42)), ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
        $g.DrawString('LQ', $font, [System.Drawing.Brushes]::White, (New-Object System.Drawing.RectangleF 0, ([single]($n * -0.04)), $n, $n), $fmt)
        $g.Dispose()
        $ms = New-Object System.IO.MemoryStream; $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
        , @($n, $ms.ToArray())
    }
    $out = New-Object System.IO.MemoryStream; $w = New-Object System.IO.BinaryWriter $out
    $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$frames.Count)
    $off = 6 + 16 * $frames.Count
    foreach ($f in $frames) {
        $s = if ($f[0] -ge 256) { 0 } else { $f[0] }
        $w.Write([byte]$s); $w.Write([byte]$s); $w.Write([byte]0); $w.Write([byte]0)
        $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$f[1].Length); $w.Write([uint32]$off)
        $off += $f[1].Length
    }
    foreach ($f in $frames) { $w.Write($f[1]) }
    [System.IO.File]::WriteAllBytes($ico, $out.ToArray())
}

$exe = Join-Path $dist 'Lumen Quote SaaS.exe'
$cscArgs = @(
    '/nologo', '/target:winexe', '/platform:x64', '/optimize+',
    "/out:$exe", "/win32icon:$ico",
    '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll',
    "/reference:$lib\Microsoft.Web.WebView2.Core.dll", "/reference:$lib\Microsoft.Web.WebView2.WinForms.dll",
    "/resource:$lib\Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.Core.dll",
    "/resource:$lib\Microsoft.Web.WebView2.WinForms.dll,Microsoft.Web.WebView2.WinForms.dll",
    "/resource:$lib\WebView2Loader.dll,WebView2Loader.dll",
    (Join-Path $here 'Program.cs'), $release
)
& $csc $cscArgs
if ($LASTEXITCODE) { throw "Build failed" }
Sign-Release $exe
"Built $exe ($([Math]::Round((Get-Item $exe).Length / 1KB)) KB)"

# Installer: one file carrying the app, for this laptop or any other Windows PC.
$setup = Join-Path $dist 'Lumen Quote Setup.exe'
& $csc '/nologo' '/target:winexe' '/platform:anycpu' '/optimize+' "/out:$setup" "/win32icon:$ico" `
    '/reference:System.Windows.Forms.dll' "/resource:$exe,app.exe" (Join-Path $here 'Setup.cs') $release
if ($LASTEXITCODE) { throw "Setup build failed" }
Sign-Release $setup
Get-FileHash -Algorithm SHA256 $setup
"Built $setup ($([Math]::Round((Get-Item $setup).Length / 1KB)) KB)"
