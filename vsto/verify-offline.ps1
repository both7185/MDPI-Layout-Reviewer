# Shows that the add-in's reviewer page makes no network connections.
#
# It starts the add-in's WebView2 outside Word, with the same switches and the same request
# blocker as the add-in (ReviewerPane.cs), loads the built page, makes the page try to reach
# Google and Microsoft, and then lists every TCP/UDP connection owned by that WebView2's
# processes. It does this twice: with both layers (blocker + switches) and with the switches alone.
# A last run without the blocking (the control) shows that the same measurement
# does see connections when there are some.
#
# Run after build.bat:  powershell -ExecutionPolicy Bypass -File vsto\verify-offline.ps1
# Optional: -AddInFolder <folder with MdpiReviewerAddIn.dll and web\index.html> (e.g. the installed
#           copy in %LOCALAPPDATA%\MDPILayoutReviewer\AddIn), -SkipControl
param(
  # Next to install.bat in dist\MDPILayoutReviewer the add-in is in AddIn\; in the repo it is the build output.
  [string]$AddInFolder = $(if (Test-Path (Join-Path $PSScriptRoot 'AddIn\web')) { Join-Path $PSScriptRoot 'AddIn' } else { Join-Path $PSScriptRoot 'MdpiReviewerAddIn\bin\Release' }),
  [switch]$SkipControl
)
$ErrorActionPreference = 'Stop'
if ([Threading.Thread]::CurrentThread.GetApartmentState() -ne 'STA') { throw 'Run with powershell.exe (STA), not pwsh -MTA.' }

# Keep in sync with ReviewerPane.BrowserArguments.
$addinArgs = '--disable-background-networking --disable-component-update --disable-sync ' +
             '--no-pings --disable-domain-reliability --disable-features=msSmartScreenProtection ' +
             '--host-resolver-rules="MAP * ~NOTFOUND" --proxy-server="http://127.0.0.1:9" --proxy-bypass-list="<-loopback>"'

$web = Join-Path $AddInFolder 'web'
if (-not (Test-Path (Join-Path $web 'index.html'))) { throw "No web\index.html in $AddInFolder. Run build.bat first." }
Add-Type -AssemblyName System.Windows.Forms
Add-Type -Path (Join-Path $AddInFolder 'Microsoft.Web.WebView2.Core.dll')
Add-Type -Path (Join-Path $AddInFolder 'Microsoft.Web.WebView2.WinForms.dll')
$arch = if ([Environment]::Is64BitProcess) { 'x64' } else { 'x86' }
[Microsoft.Web.WebView2.Core.CoreWebView2Environment]::SetLoaderDllFolderPath((Join-Path $AddInFolder "runtimes\win-$arch\native"))

# Addresses the page is told to try. All must fail in the add-in.
$probes = @('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans', 'https://www.microsoft.com/', 'https://8.8.8.8/', 'https://example.com/')

function Test-Run([string]$label, [string]$browserArgs, [bool]$blockRequests) {
  $dataDir = Join-Path ([IO.Path]::GetTempPath()) ('mdpi-verify-' + [guid]::NewGuid().ToString('N'))
  $form = New-Object System.Windows.Forms.Form
  $form.Text = "MDPI add-in offline check: $label"; $form.Width = 700; $form.Height = 700
  $wv = New-Object Microsoft.Web.WebView2.WinForms.WebView2
  $wv.Dock = 'Fill'; $form.Controls.Add($wv)
  $script:result = $null
  $form.Add_Shown({
    $opts = New-Object Microsoft.Web.WebView2.Core.CoreWebView2EnvironmentOptions($browserArgs)
    $envTask = [Microsoft.Web.WebView2.Core.CoreWebView2Environment]::CreateAsync($null, $dataDir, $opts)
    while (-not $envTask.IsCompleted) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 20 }
    $t = $wv.EnsureCoreWebView2Async($envTask.Result)
    while (-not $t.IsCompleted) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 20 }
    $core = $wv.CoreWebView2
    $core.SetVirtualHostNameToFolderMapping('reviewer.local', $web, 'Deny')
    $script:blocked = New-Object System.Collections.Generic.List[string]
    if ($blockRequests) {
      $core.AddWebResourceRequestedFilter('*', 'All')
      $core.add_WebResourceRequested({ param($s, $e)
        $u = [Uri]$e.Request.Uri
        if (-not ($u.Scheme -in 'data','blob','about' -or ($u.Scheme -eq 'https' -and $u.Host -eq 'reviewer.local'))) {
          $script:blocked.Add($e.Request.Uri)
          $e.Response = $core.Environment.CreateWebResourceResponse($null, 403, 'Blocked: offline add-in', '')
        }
      })
    }
    $core.add_NavigationCompleted({ $script:navOk = $args[1].IsSuccess; $script:navDone = $true })
    $script:navDone = $false
    $core.Navigate('https://reviewer.local/index.html')
    $sw = [Diagnostics.Stopwatch]::StartNew()
    while (-not $script:navDone -and $sw.Elapsed.TotalSeconds -lt 30) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 20 }

    # Make the page try to go online.
    $js = 'window.__probe = []; (async () => { for (const u of ' + (ConvertTo-Json @($probes) -Compress) + ') { try { await fetch(u, { mode: "no-cors" }); window.__probe.push(u + " -> got a response"); } catch (e) { window.__probe.push(u + " -> failed"); } } })(); 0'
    $p = $core.ExecuteScriptAsync($js)
    while (-not $p.IsCompleted) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 20 }
    # Give the probes, and any background service, time to connect if they are going to.
    $sw.Restart(); while ($sw.Elapsed.TotalSeconds -lt 20) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 50 }
    $p = $core.ExecuteScriptAsync('window.__probe.join("\n")')
    while (-not $p.IsCompleted) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 20 }

    $procs = @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -like "*$dataDir*" })
    $ids = @($procs | ForEach-Object { [int]$_.ProcessId })
    $tcp = @(Get-NetTCPConnection -ErrorAction SilentlyContinue | Where-Object { $ids -contains [int]$_.OwningProcess -and $_.State -ne 'Bound' -and $_.State -ne 'Listen' })
    $udp = @(Get-NetUDPEndpoint -ErrorAction SilentlyContinue | Where-Object { $ids -contains [int]$_.OwningProcess })
    $title = $core.DocumentTitle
    $script:result = [pscustomobject]@{
      Label = $label; PageLoaded = $script:navOk; PageTitle = $title; Processes = $ids.Count
      Probes = ($p.Result | ConvertFrom-Json); BlockedRequests = $script:blocked.Count
      Tcp = @($tcp | ForEach-Object { "$($_.RemoteAddress):$($_.RemotePort) $($_.State)" }); Udp = @($udp | ForEach-Object { "$($_.LocalAddress):$($_.LocalPort)" })
    }
    $form.Close()
  })
  [void]$form.ShowDialog()
  $wv.Dispose(); $form.Dispose()
  Start-Sleep -Seconds 2
  Remove-Item -Recurse -Force $dataDir -ErrorAction SilentlyContinue
  return $script:result
}

function Show-Result($r) {
  Write-Host ''
  Write-Host "== $($r.Label) ==" -ForegroundColor Cyan
  Write-Host "Page loaded: $($r.PageLoaded)  ($($r.PageTitle)),  WebView2 processes: $($r.Processes)"
  Write-Host 'The page tried to reach (a "response" in the add-in run is the blocker''s own 403 reply, made on this computer):'
  $r.Probes -split "`n" | ForEach-Object { Write-Host "  $_" }
  Write-Host "Requests stopped by the add-in's blocker: $($r.BlockedRequests) of $($probes.Count) attempts"
  Write-Host "Network connections of these processes: TCP $($r.Tcp.Count), UDP $($r.Udp.Count)"
  $r.Tcp + $r.Udp | ForEach-Object { Write-Host "  $_" }
}

$addin = Test-Run 'Add-in settings' $addinArgs $true
Show-Result $addin
# Second layer alone: the start-up switches with the request blocker turned off.
$layer2 = Test-Run 'Switches only (blocker off)' $addinArgs $false
Show-Result $layer2
if (-not $SkipControl) {
  $control = Test-Run 'Control: same page, no blocking' '' $false
  Show-Result $control
}
Write-Host ''
$ok = $addin.PageLoaded -and $addin.Tcp.Count -eq 0 -and $addin.Udp.Count -eq 0 -and $addin.BlockedRequests -ge $probes.Count -and
      $layer2.PageLoaded -and $layer2.Tcp.Count -eq 0 -and $layer2.Udp.Count -eq 0 -and -not ($layer2.Probes -match 'got a response')
if ($ok) { Write-Host 'RESULT: PASS. With the add-in settings the reviewer opened no network connection, and every attempt to go online failed.' -ForegroundColor Green; exit 0 }
else { Write-Host 'RESULT: FAIL. See above.' -ForegroundColor Red; exit 1 }
