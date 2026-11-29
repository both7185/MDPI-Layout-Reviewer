@echo off
rem Removes the MDPI Layout Reviewer Word add-in for the current user.
setlocal
tasklist /FI "IMAGENAME eq WINWORD.EXE" 2>nul | find /I "WINWORD.EXE" >nul
if not errorlevel 1 ( echo Please close Word, then run uninstall.bat again. & pause & exit /b 1 )

reg delete "HKCU\Software\Microsoft\Office\Word\Addins\MdpiReviewerAddIn" /f >nul 2>&1
if exist "%~dp0thumbprint.txt" (
  set /p TP=<"%~dp0thumbprint.txt"
)
if defined TP (
  certutil -user -delstore TrustedPublisher %TP% >nul 2>&1
  certutil -user -delstore Root %TP% >nul 2>&1
)
rem Also removes the reviewer's local WebView2 profile and any leftover document copy.
if exist "%LOCALAPPDATA%\MDPILayoutReviewer" rmdir /s /q "%LOCALAPPDATA%\MDPILayoutReviewer"
echo Uninstalled.
pause
