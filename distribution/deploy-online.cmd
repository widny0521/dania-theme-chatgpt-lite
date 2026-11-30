@echo off
setlocal
if exist "%~dp0runtime\node.exe" goto deploy
where node.exe >nul 2>nul
if not errorlevel 1 (
  node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"
  if not errorlevel 1 goto deploy
)
set "DANIA_RUNTIME=%~dp0runtime"
echo Downloading the verified Node.js runtime for Windows x64...
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; Add-Type -AssemblyName System.IO.Compression.FileSystem; $tmp=[IO.Path]::Combine([IO.Path]::GetTempPath(), 'dania-node-' + [Guid]::NewGuid().ToString('N') + '.zip'); $dest=$env:DANIA_RUNTIME; $pending=[IO.Path]::Combine($dest, 'node-' + [Guid]::NewGuid().ToString('N') + '.tmp'); try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 180 -Uri 'https://nodejs.org/dist/v24.22.3/node-v24.22.3-win-x64.zip' -OutFile $tmp; $stream=[IO.File]::OpenRead($tmp); $sha=[Security.Cryptography.SHA256]::Create(); try { $actual=[BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') } finally { $stream.Dispose(); $sha.Dispose() }; if ($actual -ne 'E612AF99F626AB415EA225AF6BCE5C971FEB448CB5CAE250BB1C3FA50C5F7D9F') { throw 'Node.js archive checksum mismatch' }; [void][IO.Directory]::CreateDirectory($dest); $zip=[IO.Compression.ZipFile]::OpenRead($tmp); try { [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry('node-v24.22.3-win-x64/node.exe'),$pending); [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry('node-v24.22.3-win-x64/LICENSE'),[IO.Path]::Combine($dest,'LICENSE'),$true) } finally { $zip.Dispose() }; [IO.File]::Move($pending,[IO.Path]::Combine($dest,'node.exe')) } finally { if ([IO.File]::Exists($tmp)) { [IO.File]::Delete($tmp) }; if ([IO.File]::Exists($pending)) { [IO.File]::Delete($pending) } }"
if errorlevel 1 (
  echo Runtime preparation failed. Retry with Internet access or install Node.js 20 or later, then run deploy.cmd again.
  pause
  exit /b 1
)
:deploy
call "%~dp0deploy-local.cmd" %*
exit /b %ERRORLEVEL%
