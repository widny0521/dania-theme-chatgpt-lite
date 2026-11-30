import { spawnSync } from 'node:child_process';
import {
  closeSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync,
  readSync, renameSync, rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const CELL_WIDTH = 192;
const CELL_HEIGHT = 208;
const COLUMNS = 8;
const WIDTH = COLUMNS * CELL_WIDTH;
const V1_HEIGHT = CELL_HEIGHT * 9;
const V2_HEIGHT = CELL_HEIGHT * 11;
const FRAME_COUNTS = [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8];
const PNG_SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
const USAGE = 'Usage: node pets/install.mjs <sprite.png|sprite.webp> [--id <id>] [--name <name>] [--description <text>] [--codex-home <path>]';

// WPF uses Windows Imaging Component to decode to BGRA. Pass image bytes on
// stdin so filenames and other user input never become PowerShell source.
const DECODE_IMAGE = Buffer.from(String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
try {
  Add-Type -AssemblyName PresentationCore
  $inputStream = [System.IO.MemoryStream]::new()
  [Console]::OpenStandardInput().CopyTo($inputStream)
  $inputStream.Position = 0
  $decoder = [Windows.Media.Imaging.BitmapDecoder]::Create(
    $inputStream, [Windows.Media.Imaging.BitmapCreateOptions]::PreservePixelFormat,
    [Windows.Media.Imaging.BitmapCacheOption]::OnDemand
  )
  if ($decoder.Frames.Count -ne 1) {
    throw 'The sprite sheet must be a single static image.'
  }
  $frame = $decoder.Frames[0]
  if ($frame.PixelWidth -ne ${WIDTH} -or $frame.PixelHeight -notin ${V1_HEIGHT}, ${V2_HEIGHT}) {
    throw 'Expected a ${WIDTH} x ${V2_HEIGHT} v2 or ${WIDTH} x ${V1_HEIGHT} v1 sprite sheet.'
  }
  $bitmap = [Windows.Media.Imaging.FormatConvertedBitmap]::new(
    $frame, [Windows.Media.PixelFormats]::Bgra32, $null, 0
  )
  $stride = $bitmap.PixelWidth * 4
  $pixels = [byte[]]::new($stride * $bitmap.PixelHeight)
  $bitmap.CopyPixels($pixels, $stride, 0)
  $outputStream = [Console]::OpenStandardOutput()
  $outputStream.Write($pixels, 0, $pixels.Length)
  $outputStream.Flush()
} catch {
  $failure = $_.Exception.GetBaseException()
  if (('{0:X8}' -f $failure.HResult) -eq '88982F50') {
    [Console]::Error.WriteLine('WINCODEC_ERR_COMPONENTNOTFOUND')
  } else {
    [Console]::Error.WriteLine($failure.Message)
  }
  exit 1
}
`, 'utf16le').toString('base64');

function readImage(filename) {
  const file = openSync(filename, 'r');
  try {
    const stat = fstatSync(file);
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_IMAGE_BYTES) {
      throw new Error('The sprite sheet must be a file no larger than 20 MiB.');
    }
    const bytes = Buffer.allocUnsafe(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(file, bytes, length, bytes.length - length, null);
      if (count === 0) break;
      length += count;
    }
    if (length !== stat.size) throw new Error('The sprite sheet changed while it was being read.');
    return bytes.subarray(0, length);
  } finally {
    closeSync(file);
  }
}

function imageFormat(filename, bytes) {
  const png = bytes.subarray(0, 8).equals(PNG_SIGNATURE);
  const webp = bytes.toString('latin1', 0, 4) === 'RIFF'
    && bytes.toString('latin1', 8, 12) === 'WEBP';
  const format = png ? 'png' : webp ? 'webp' : undefined;
  if (!format || path.extname(filename).toLowerCase() !== `.${format}`) {
    throw new Error('Expected a PNG or WebP file with the matching .png or .webp extension.');
  }
  // The WIC codec may decode only the first frame of animated PNG or WebP.
  const offset = png ? 8 : 12;
  for (let start = offset; start + 8 <= bytes.length;) {
    const chunk = png ? bytes.toString('latin1', start + 4, start + 8)
      : bytes.toString('latin1', start, start + 4);
    const length = png ? bytes.readUInt32BE(start) : bytes.readUInt32LE(start + 4);
    if (png ? chunk === 'acTL' : chunk === 'ANIM' || chunk === 'ANMF') {
      throw new Error('The sprite sheet must be a single static image.');
    }
    start += (png ? 12 : 8 + (length % 2)) + length;
  }
  return format;
}

function decodeImage(bytes, format) {
  if (process.platform !== 'win32') throw new Error('The native pet installer requires Windows.');
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows',
    'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const result = spawnSync(powershell, [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', DECODE_IMAGE,
  ], { input: bytes, maxBuffer: WIDTH * V2_HEIGHT * 4 + 1024, timeout: 30_000, windowsHide: true });
  if (result.error) throw new Error(`Windows image decoder failed: ${result.error.message}`);
  if (result.status !== 0) {
    const detail = result.stderr.toString().trim();
    const hint = format === 'webp' ? ' If Windows cannot decode WebP, export the sheet as a transparent PNG.' : '';
    throw new Error(`Could not decode the sprite sheet. ${detail}${hint}`);
  }
  return result.stdout;
}

function validateGrid(pixels) {
  const height = pixels.length / (WIDTH * 4);
  if (height !== V1_HEIGHT && height !== V2_HEIGHT) throw new Error('Windows returned invalid sprite pixel data.');
  const rows = height / CELL_HEIGHT;
  const cellArea = CELL_WIDTH * CELL_HEIGHT;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const startX = column * CELL_WIDTH;
      const startY = row * CELL_HEIGHT;
      let visible = 0;
      for (let y = startY; y < startY + CELL_HEIGHT; y += 1) {
        let alpha = (y * WIDTH + startX) * 4 + 3;
        for (let x = 0; x < CELL_WIDTH; x += 1, alpha += 4) {
          if (pixels[alpha] > 0) visible += 1;
        }
      }
      const location = `row ${row + 1}, column ${column + 1}`;
      if (column >= FRAME_COUNTS[row]) {
        if (visible > 0) throw new Error(`Unused cell at ${location} must be transparent.`);
      } else if (visible < 50 || visible > cellArea * 0.95) {
        throw new Error(`Frame at ${location} must contain a visible sprite on a transparent background.`);
      }
    }
  }
  return height === V2_HEIGHT ? 2 : 1;
}

function existingPet(directory, manifest, sheetPath, bytes) {
  const stat = lstatSync(directory, { throwIfNoEntry: false });
  if (!stat) return false;
  if (stat.isDirectory()) {
    const manifestPath = path.join(directory, 'pet.json');
    const sheet = path.join(directory, sheetPath);
    const existingManifest = lstatSync(manifestPath, { throwIfNoEntry: false });
    const existingSheet = lstatSync(sheet, { throwIfNoEntry: false });
    if (existingManifest?.isFile() && existingManifest.size === Buffer.byteLength(manifest)
      && existingSheet?.isFile() && existingSheet.size === bytes.length
      && readFileSync(manifestPath, 'utf8') === manifest && readFileSync(sheet).equals(bytes)) {
      return true;
    }
  }
  throw new Error(`A pet already exists at "${directory}". Choose another --id.`);
}

export function installPet(filename, {
  id = 'dania',
  name = 'Dania',
  description = '',
  codexHome = process.env.CODEX_HOME || path.join(homedir(), '.codex'),
} = {}) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(id)) {
    throw new Error('Invalid pet ID. Use 1–64 lowercase letters, digits or hyphens, starting with a letter or digit.');
  }
  if (!name.trim()) throw new Error('The pet name must not be empty.');
  const bytes = readImage(filename);
  const format = imageFormat(filename, bytes);
  const version = validateGrid(decodeImage(bytes, format));
  const spritesheetPath = `spritesheet.${format}`;
  const manifest = JSON.stringify({
    id, displayName: name.trim(), description: description.trim(), spriteVersionNumber: version, spritesheetPath,
  }, null, 2) + '\n';

  const home = path.resolve(codexHome);
  const pets = path.join(home, 'pets');
  const directory = path.join(pets, id);
  const petsStat = lstatSync(pets, { throwIfNoEntry: false });
  if (petsStat && !petsStat.isDirectory()) throw new Error('The pets path must be a regular directory.');
  if (existingPet(directory, manifest, spritesheetPath, bytes)) return { directory, version, installed: false };

  mkdirSync(pets, { recursive: true });
  if (!lstatSync(pets).isDirectory()) throw new Error('The pets path must be a regular directory.');

  // Stage next to the catalog so Refresh cannot see a partially written pet.
  const staging = mkdtempSync(path.join(home, '.pet-install-'));
  try {
    writeFileSync(path.join(staging, spritesheetPath), bytes, { flag: 'wx' });
    writeFileSync(path.join(staging, 'pet.json'), manifest, { flag: 'wx' });
    try {
      renameSync(staging, directory);
    } catch (error) {
      if (existingPet(directory, manifest, spritesheetPath, bytes)) return { directory, version, installed: false };
      throw error;
    }
    return { directory, version, installed: true };
  } finally {
    if (lstatSync(staging, { throwIfNoEntry: false })) {
      for (const filename of [spritesheetPath, 'pet.json']) {
        const entry = path.join(staging, filename);
        if (lstatSync(entry, { throwIfNoEntry: false })) unlinkSync(entry);
      }
      rmdirSync(staging);
    }
  }
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(USAGE);
    return;
  }
  const [filename, ...flags] = args;
  if (!filename || filename.startsWith('--')) throw new Error(USAGE);
  const keys = new Map([
    ['--id', 'id'], ['--name', 'name'], ['--description', 'description'], ['--codex-home', 'codexHome'],
  ]);
  const options = {};
  for (let index = 0; index < flags.length; index += 2) {
    const flag = flags[index];
    const key = keys.get(flag);
    const value = flags[index + 1];
    if (!key || key in options || !value || value.startsWith('--')) throw new Error(`Invalid option "${flag}".\n${USAGE}`);
    options[key] = value;
  }
  const result = installPet(filename, options);
  console.log(`${result.installed ? 'Installed' : 'Already installed'} pet v${result.version}: ${result.directory}`);
  console.log('In ChatGPT Desktop, select Settings > Pets > Refresh and choose your pet.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
