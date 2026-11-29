@echo off
rem Installs the MDPI Layout Reviewer Word add-in for the current user (no admin rights needed).
rem Copies the add-in to %LOCALAPPDATA%\MDPILayoutReviewer\AddIn, trusts its certificate and
rem registers it with Word (HKCU ... \Word\Addins, LoadBehavior=3 = load every time Word starts).
setlocal
set "SRC=%~dp0AddIn"
set "DEST=%LOCALAPPDATA%\MDPILayoutReviewer\AddIn"
set "KEY=HKCU\Software\Microsoft\Office\Word\Addins\MdpiReviewerAddIn"

tasklist /FI "IMAGENAME eq WINWORD.EXE" 2>nul | find /I "WINWORD.EXE" >nul
if not errorlevel 1 ( echo Please close Word, then run install.bat again. & pause & exit /b 1 )
if not exist "%SRC%\MdpiReviewerAddIn.vsto" ( echo AddIn\MdpiReviewerAddIn.vsto not found next to install.bat. & pause & exit /b 1 )

echo Copying the add-in...
robocopy "%SRC%" "%DEST%" /MIR /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 ( echo Copy failed. & pause & exit /b 1 )

if exist "%~dp0MdpiReviewer.cer" (
  echo Trusting the add-in certificate...
  certutil -user -f -addstore TrustedPublisher "%~dp0MdpiReviewer.cer" >nul
  rem A self-signed test certificate must also be a trusted root; Windows asks to confirm: press Yes.
  certutil -user -f -addstore Root "%~dp0MdpiReviewer.cer" >nul
)

echo Registering with Word...
set "MAN=%DEST:\=/%"
reg add "%KEY%" /v Description /t REG_SZ /d "Checks manuscripts against The MDPI Layout Style Guide, offline" /f >nul
reg add "%KEY%" /v FriendlyName /t REG_SZ /d "MDPI Layout Reviewer" /f >nul
reg add "%KEY%" /v LoadBehavior /t REG_DWORD /d 3 /f >nul
reg add "%KEY%" /v Manifest /t REG_SZ /d "file:///%MAN%/MdpiReviewerAddIn.vsto|vstolocal" /f >nul

echo.
echo Installed. Open Word: the MDPI tab has "Check this document".
pause
