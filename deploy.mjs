import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const project = 'dania-theme-chatgpt-lite';
const sourceRoot = path.dirname(fileURLToPath(import.meta.url));
const marketplaceFile = path.join('.agents', 'plugins', 'marketplace.json');

export function parseOptions(args) {
  const result = { theme: 'dark', open: true, pet: undefined };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    switch (arg) {
      case '--dark':
      case '--light':
        result.theme = arg.slice(2);
        break;
      case '--no-open':
        result.open = false;
        break;
      case '--pet':
        result.pet = args[++index];
        if (!result.pet || result.pet.startsWith('--')) throw new Error('--pet requires a path to a sprite sheet');
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }
  return result;
}

export function stageMarketplace(source, localAppData) {
  const storage = path.resolve(localAppData, 'DaniaThemeChatGPTLite');
  const destination = path.join(storage, 'marketplace');
  mkdirSync(storage, { recursive: true });
  const temp = mkdtempSync(path.join(storage, 'staging-'));
  const staged = path.join(temp, 'marketplace');
  const backup = path.join(temp, 'previous');
  let retainBackup = false;
  try {
    mkdirSync(path.dirname(path.join(staged, marketplaceFile)), { recursive: true });
    copyFileSync(path.join(source, marketplaceFile), path.join(staged, marketplaceFile));
    const stagedPlugin = path.join(staged, 'plugin');
    cpSync(path.join(source, 'plugin'), stagedPlugin, { recursive: true });
    const runtime = path.join(source, 'runtime');
    if (existsSync(path.join(runtime, 'node.exe'))) {
      const stagedRuntime = path.join(stagedPlugin, 'runtime');
      mkdirSync(stagedRuntime);
      for (const filename of ['node.exe', 'LICENSE']) copyFileSync(path.join(runtime, filename), path.join(stagedRuntime, filename));
      const manifestFile = path.join(stagedPlugin, 'mcp.json');
      const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
      manifest.mcpServers['dania-panel'].command = './runtime/node.exe';
      writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    }
    if (existsSync(destination)) renameSync(destination, backup);
    try {
      renameSync(staged, destination);
    } catch (error) {
      if (existsSync(backup)) {
        try {
          renameSync(backup, destination);
        } catch {
          retainBackup = true;
          throw new Error(`Marketplace update failed. Previous files are in ${backup}`, { cause: error });
        }
      }
      throw error;
    }
    return destination;
  } finally {
    if (!retainBackup) rmSync(temp, { recursive: true, force: true });
  }
}

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${path.basename(command)} ${args.slice(0, 3).join(' ')} failed (exit ${result.status ?? result.signal})`);
}

export function installPlugin(codex, marketplace, invoke = run) {
  invoke(codex, ['plugin', 'marketplace', 'add', marketplace]);
  try {
    invoke(codex, ['plugin', 'add', `${project}@${project}`]);
  } catch (error) {
    throw new Error(`${error.message}. If the plugin is in use, fully quit ChatGPT from the system tray and retry deploy.cmd.`, { cause: error });
  }
}

function windowsPowerShell() {
  return path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

function locateCodex() {
  const command = [
    "$package = Get-AppxPackage -Name 'OpenAI.Codex' | Sort-Object Version -Descending | Select-Object -First 1",
    "if ($package) { $candidate = Join-Path $package.InstallLocation 'app/resources/codex.exe'; if (Test-Path -LiteralPath $candidate -PathType Leaf) { $candidate; exit } }",
    "$cli = Get-Command codex.exe -ErrorAction SilentlyContinue | Select-Object -First 1; if ($cli) { $cli.Source }",
  ].join('; ');
  const result = spawnSync(windowsPowerShell(), ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); ${command}`], {
    encoding: 'utf8', windowsHide: true,
  });
  const executable = result.status === 0 && result.stdout.trim();
  if (!executable) throw new Error('Install the current Windows ChatGPT desktop app and initialize it before deployment.');
  return executable;
}

function openThemeSettings(variant) {
  const share = readFileSync(path.join(sourceRoot, 'theme', `dania-${variant}.theme.txt`), 'utf8').trim();
  const script = "Set-Clipboard -Value ([Console]::In.ReadToEnd()); Start-Process 'codex://settings'";
  const result = spawnSync(windowsPowerShell(), ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference = 'Stop'; ${script}`], {
    input: share, stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    console.warn(`Open Settings > Appearance manually and copy theme/dania-${variant}.theme.txt.`);
  } else {
    console.log(`Copied the ${variant} theme. In Settings > Appearance, select Import for ${variant}, then paste.`);
  }
}

function main() {
  if (process.platform !== 'win32') throw new Error('This deployment launcher targets Windows.');
  if (Number(process.versions.node.split('.')[0]) < 20) throw new Error('Node.js 20 or later is required.');
  if (!process.env.LOCALAPPDATA) throw new Error('Windows did not provide a local app data directory.');
  const options = parseOptions(process.argv.slice(2));
  const codex = locateCodex();
  const marketplace = stageMarketplace(sourceRoot, process.env.LOCALAPPDATA);
  installPlugin(codex, marketplace);
  if (options.pet) run(process.execPath, [path.join(sourceRoot, 'pets', 'install.mjs'), path.resolve(options.pet)]);
  if (options.open) openThemeSettings(options.theme);
  console.log('Restart ChatGPT if the installed plugin does not appear. See README.md for setup and themes.');
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  try {
    main();
  } catch (error) {
    console.error(`Deployment failed: ${error.message}`);
    process.exitCode = 1;
  }
}
