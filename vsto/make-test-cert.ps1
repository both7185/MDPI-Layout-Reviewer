# Makes a self-signed code-signing certificate for testing the add-in, and tells the project to
# sign with it (writes vsto\signing.props, which is not committed).
# Run once per computer:  powershell -ExecutionPolicy Bypass -File vsto\make-test-cert.ps1
# For colleagues' computers, use a real code-signing certificate from IT instead (see README.md).
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$subject = 'CN=MDPI Layout Reviewer (test)'

$cert = Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.Subject -eq $subject -and $_.NotAfter -gt (Get-Date) -and $_.HasPrivateKey } | Select-Object -First 1
if (-not $cert) {
  # ClickOnce/VSTO manifest signing needs a key in a legacy CSP, not a CNG key.
  $cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject $subject `
    -CertStoreLocation Cert:\CurrentUser\My -KeyExportPolicy Exportable `
    -Provider 'Microsoft Enhanced RSA and AES Cryptographic Provider' -KeySpec Signature `
    -KeyLength 2048 -HashAlgorithm SHA256 -NotAfter (Get-Date).AddYears(3)
  Write-Host "Created certificate $($cert.Thumbprint)"
} else {
  Write-Host "Using existing certificate $($cert.Thumbprint)"
}

New-Item -ItemType Directory -Force (Join-Path $here 'cert') | Out-Null
Export-Certificate -Cert $cert -FilePath (Join-Path $here 'cert\MdpiReviewer.cer') | Out-Null
Set-Content -Encoding ASCII (Join-Path $here 'cert\thumbprint.txt') $cert.Thumbprint

@"
<Project xmlns="http://schemas.microsoft.com/developer/msbuild/2003">
  <PropertyGroup>
    <ManifestCertificateThumbprint>$($cert.Thumbprint)</ManifestCertificateThumbprint>
  </PropertyGroup>
</Project>
"@ | Set-Content -Encoding UTF8 (Join-Path $here 'signing.props')
Write-Host 'Wrote vsto\signing.props and vsto\cert\MdpiReviewer.cer'
