@echo off
rem Builds the add-in (Release) and puts an installable folder in vsto\dist\MDPILayoutReviewer.
rem Needs: Visual Studio 2022 with the "Office/SharePoint development" workload, Node.js 18+.
setlocal
cd /d "%~dp0"

if not exist signing.props (
  echo No signing certificate yet, making a test one...
  powershell -NoProfile -ExecutionPolicy Bypass -File make-test-cert.ps1 || goto :fail
)

set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" ( echo Visual Studio 2022 is not installed. & goto :fail )
set "MSBUILD="
for /f "usebackq delims=" %%i in (`"%VSWHERE%" -latest -requires Microsoft.VisualStudio.Workload.Office -find MSBuild\**\Bin\MSBuild.exe`) do set "MSBUILD=%%i"
if not defined MSBUILD ( echo Visual Studio needs the "Office/SharePoint development" workload. Open Visual Studio Installer ^> Modify. & goto :fail )

"%MSBUILD%" MdpiReviewerAddIn\MdpiReviewerAddIn.csproj /restore /p:Configuration=Release /v:minimal /nologo || goto :fail

set "OUT=dist\MDPILayoutReviewer"
if exist "%OUT%" rmdir /s /q "%OUT%"
robocopy MdpiReviewerAddIn\bin\Release "%OUT%\AddIn" /E /XF *.pdb /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 goto :fail
copy /y installer\install.bat "%OUT%\" >nul
copy /y installer\uninstall.bat "%OUT%\" >nul
copy /y cert\MdpiReviewer.cer "%OUT%\" >nul
copy /y cert\thumbprint.txt "%OUT%\" >nul
copy /y verify-offline.ps1 "%OUT%\" >nul
echo.
echo Done: %CD%\%OUT%
echo Run install.bat in that folder (close Word first).
exit /b 0

:fail
echo.
echo Build failed.
exit /b 1
