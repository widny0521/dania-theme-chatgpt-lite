import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const installer = fileURLToPath(new URL('../pets/install.mjs', import.meta.url));
const frameCounts = [6, 8, 8, 4, 5, 8, 6, 6, 6, 8, 8];

function crc32(bytes) {
  let checksum = 0xffffffff;
  for (const byte of bytes) {
    checksum ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      const polynomial = checksum & 1 ? 0xedb88320 : 0;
      checksum = (checksum >>> 1) ^ polynomial;
    }
  }
  return (checksum ^ 0xffffffff) >>> 0;
}

function pngChunk(type, contents) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(contents.length);
  const data = Buffer.concat([Buffer.from(type), contents]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(data));
  return Buffer.concat([length, data, checksum]);
}

function spritePng({ width = 1536, rows = 11, omit, fill, animated = false } = {}) {
  const height = rows * 208;
  const stride = 1 + width * 4;
  const pixels = Buffer.alloc(stride * height);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const cell = row + ',' + column;
      if (cell === omit || (column >= frameCounts[row] && cell !== fill)) continue;
      for (let y = row * 208 + 50; y < row * 208 + 58; y += 1) {
        for (let x = column * 192 + 50; x < Math.min(width, column * 192 + 58); x += 1) {
          pixels[y * stride + 1 + x * 4 + 3] = 255;
        }
      }
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pngChunk('IHDR', header),
    ...(animated ? [pngChunk('acTL', Buffer.from('0000000200000000', 'hex'))] : []),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function testInstall(t, image, extension = '.png') {
  const temporary = mkdtempSync(path.join(tmpdir(), 'dania pet '));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const input = path.join(temporary, "sprite [local] & original" + extension);
  const codexHome = path.join(temporary, 'isolated profile');
  writeFileSync(input, image);
  const install = (...args) => spawnSync(process.execPath, [installer, input, ...args], {
    cwd: temporary,
    encoding: 'utf8',
    env: { ...process.env, CODEX_HOME: codexHome },
  });
  return { install, input, codexHome };
}

test('installs v2 bytes and a versioned manifest in the isolated Windows profile', { skip: process.platform !== 'win32' }, (t) => {
  const input = spritePng();
  const { install, codexHome } = testInstall(t, input);

  const result = install('--id', 'my-pet', '--name', '丹妮', '--description', 'Local dog');
  assert.equal(result.status, 0, result.stderr);
  const location = path.join(codexHome, 'pets', 'my-pet');
  const manifest = JSON.parse(readFileSync(path.join(location, 'pet.json'), 'utf8'));
  assert.deepEqual(manifest, {
    id: 'my-pet',
    displayName: '丹妮',
    description: 'Local dog',
    spriteVersionNumber: 2,
    spritesheetPath: 'spritesheet.png',
  });
  assert.deepEqual(readFileSync(path.join(location, 'spritesheet.png')), input);
  assert.deepEqual(readdirSync(path.join(codexHome, 'pets')), ['my-pet']);
});

test('uses the local v1 manifest version for a valid nine-row sheet', { skip: process.platform !== 'win32' }, (t) => {
  const { install, codexHome } = testInstall(t, spritePng({ rows: 9 }));
  const result = install();
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(readFileSync(path.join(codexHome, 'pets', 'dania', 'pet.json'), 'utf8'));
  assert.equal(manifest.spriteVersionNumber, 1);
});

test('preserves lossless WebP bytes and the WebP manifest filename', { skip: process.platform !== 'win32' }, (t) => {
  // Same 73 small black test squares as the PNG fixture, encoded as VP8L.
  const input = Buffer.from([
    'UklGRgoBAABXRUJQVlA4TP4AAAAv/8U7Eg8QEfMfgkEjSYoO/Ds+C/Awm4roP+O2bSTRDUwJmj0+jf+LYfy35r7n',
    'SWH8H//xH//xH//xH/8Vpu44cHfHpf95+D/+4z/+4z/+4z/+4z/+d8fxH//xH//xH//xH/99ct1x0O+OS238H//x',
    'H//xH//xH/8VoOcOB/3nDpfO+D/+4z/+4z/+4z/+4z/+v3dU/uM//uM//uM//uM//uP/f4fKf/zHf/zHf/zHf/yH',
    'uu44/nfH8R//8R//8R//8R//QaA7jv/dcfzHf/zHf/zHf/zHfxD47uD4/93B8R//8R//8R//8R//waE7jv/dcfzH',
    'f/zHf/xXlvBfAw==',
  ].join(''), 'base64');
  const { install, codexHome } = testInstall(t, input, '.webp');
  const result = install();
  if (result.status === 1 && /WINCODEC_ERR_COMPONENTNOTFOUND/.test(result.stderr)) {
    return t.skip('Microsoft WebP Image Extension is unavailable');
  }
  assert.equal(result.status, 0, result.stderr);
  const location = path.join(codexHome, 'pets', 'dania');
  const manifest = JSON.parse(readFileSync(path.join(location, 'pet.json'), 'utf8'));
  assert.equal(manifest.spriteVersionNumber, 2);
  assert.equal(manifest.spritesheetPath, 'spritesheet.webp');
  assert.deepEqual(readFileSync(path.join(location, 'spritesheet.webp')), input);
});

test('rejects incorrect dimensions, empty direction cells and occupied unused cells', { skip: process.platform !== 'win32' }, async (t) => {
  const cases = [
    { name: 'wrong dimensions', fixture: { width: 1535 }, message: /1536/ },
    { name: 'empty direction', fixture: { omit: '10,7' }, message: /row 11.*column 8/i },
    { name: 'extra pixels', fixture: { fill: '0,7' }, message: /row 1.*column 8/i },
  ];
  for (const { name, fixture, message } of cases) {
    await t.test(name, (subtest) => {
      const { install, codexHome } = testInstall(subtest, spritePng(fixture));
      const result = install();
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, message);
      assert.equal(existsSync(codexHome), false);
    });
  }
});

test('rejects a misleading extension before writing the profile', { skip: process.platform !== 'win32' }, (t) => {
  const { install, codexHome } = testInstall(t, spritePng(), '.webp');
  const result = install();
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /extension/i);
  assert.equal(existsSync(codexHome), false);
});

test('rejects an APNG container before the still-image decoder can accept it', (t) => {
  const { install, codexHome } = testInstall(t, spritePng({ animated: true }));
  const result = install();
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /single static image/i);
  assert.equal(existsSync(codexHome), false);
});

test('supports exact retries and preserves an existing pet if new bytes differ', { skip: process.platform !== 'win32' }, (t) => {
  const original = spritePng();
  const { install, input, codexHome } = testInstall(t, original);
  const first = install();
  assert.equal(first.status, 0, first.stderr);
  const retry = install();
  assert.equal(retry.status, 0, retry.stderr);

  writeFileSync(input, spritePng({ rows: 9 }));
  const result = install();
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /already exists/i);
  const pets = path.join(codexHome, 'pets');
  assert.deepEqual(readdirSync(pets), ['dania']);
  assert.deepEqual(readFileSync(path.join(pets, 'dania', 'spritesheet.png')), original);
});

test('rejects path traversal and reserved Windows destination names', (t) => {
  const { install, codexHome } = testInstall(t, spritePng());
  for (const id of ['../escape', 'con', 'lpt1', 'a:b']) {
    const result = install('--id', id);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /invalid pet id/i);
  }
  assert.equal(existsSync(codexHome), false);
});
