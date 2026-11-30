@echo off
rem Builds XML Preview into xml-preview\dist\XmlPreview (XmlPreview.exe + web\).
rem Needs the .NET SDK, which comes with Visual Studio 2022 (".NET desktop development").
setlocal
cd /d "%~dp0"
where dotnet >nul 2>nul || ( echo The .NET SDK is not installed. Install Visual Studio 2022 with ".NET desktop development". & goto :fail )

if exist dist\XmlPreview rmdir /s /q dist\XmlPreview
dotnet build app\XmlPreview.csproj -c Release -o dist\XmlPreview --nologo -v minimal || goto :fail
del /q dist\XmlPreview\*.pdb 2>nul
echo.
echo Done: %CD%\dist\XmlPreview\XmlPreview.exe
exit /b 0

:fail
echo.
echo Build failed.
exit /b 1
