import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { installPlugin, parseOptions, stageMarketplace } from '../deploy.mjs';

test('defaults to dark and accepts an optional native pet sprite path', () => {
  assert.deepEqual(parseOptions([]), { theme: 'dark', open: true, pet: undefined });
  assert.deepEqual(parseOptions(['--light', '--no-open', '--pet', 'C:/my art/sprite.webp']), {
    theme: 'light', open: false, pet: 'C:/my art/sprite.webp',
  });
  assert.throws(() => parseOptions(['--pet']), /requires a path/);
  assert.throws(() => parseOptions(['--unknown']), /Unknown option/);
});

test('installs a durable marketplace copy from a source with spaces and leaves local data alone', (t) => {
  const base = mkdtempSync(path.join(tmpdir(), 'dania deploy '));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const source = path.join(base, 'release source');
  const localAppData = path.join(base, 'local app data');
  mkdirSync(path.join(source, '.agents', 'plugins'), { recursive: true });
  mkdirSync(path.join(source, 'plugin'), { recursive: true });
  writeFileSync(path.join(source, '.agents', 'plugins', 'marketplace.json'), '{"name":"dania-chatgpt-lite"}');
  writeFileSync(path.join(source, 'plugin', 'server.mjs'), '// v1\n');
  const destination = stageMarketplace(source, localAppData);
  const stateFile = path.join(destination, '..', 'unrelated.txt');
  writeFileSync(stateFile, 'keep this');
  assert.equal(readFileSync(path.join(destination, 'plugin', 'server.mjs'), 'utf8'), '// v1\n');
  writeFileSync(path.join(source, 'plugin', 'server.mjs'), '// v2\n');
  assert.equal(stageMarketplace(source, localAppData), destination);
  assert.equal(readFileSync(path.join(destination, 'plugin', 'server.mjs'), 'utf8'), '// v2\n');
  assert.equal(readFileSync(stateFile, 'utf8'), 'keep this');
  rmSync(path.join(source, 'plugin'), { recursive: true });
  assert.throws(() => stageMarketplace(source, localAppData), /ENOENT/);
  assert.equal(readFileSync(path.join(destination, 'plugin', 'server.mjs'), 'utf8'), '// v2\n');
});

test('uses the same marketplace for registration and plugin install', () => {
  const invocations = [];
  const codex = 'C:/Program Files/ChatGPT/codex.exe';
  const root = 'C:/Local App Data/dania';
  installPlugin(codex, root, (...args) => invocations.push(args));
  assert.deepEqual(invocations, [
    [codex, ['plugin', 'marketplace', 'add', root]],
    [codex, ['plugin', 'add', 'dania-theme-chatgpt-lite@dania-theme-chatgpt-lite']],
  ]);
});

test('explains how to retry when ChatGPT still holds the plugin cache open', () => {
  assert.throws(() => installPlugin('codex.exe', 'C:/marketplace', (_, args) => {
    if (args[1] === 'add') throw new Error('cache backup failed');
  }), /quit ChatGPT.*deploy\.cmd/i);
});

test('the portable release launches its bundled Node from the plugin cache', (t) => {
  const base = mkdtempSync(path.join(tmpdir(), 'dania portable '));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const source = path.join(base, 'release');
  mkdirSync(path.join(source, '.agents', 'plugins'), { recursive: true });
  mkdirSync(path.join(source, 'plugin'));
  mkdirSync(path.join(source, 'runtime'));
  writeFileSync(path.join(source, '.agents', 'plugins', 'marketplace.json'), '{}');
  writeFileSync(path.join(source, 'plugin', 'mcp.json'), JSON.stringify({ mcpServers: { 'dania-panel': { command: 'node' } } }));
  writeFileSync(path.join(source, 'runtime', 'node.exe'), 'runtime fixture');
  writeFileSync(path.join(source, 'runtime', 'LICENSE'), 'license fixture');
  const destination = stageMarketplace(source, path.join(base, 'app data'));
  const plugin = path.join(destination, 'plugin');
  const manifest = JSON.parse(readFileSync(path.join(plugin, 'mcp.json'), 'utf8'));
  assert.equal(manifest.mcpServers['dania-panel'].command, './runtime/node.exe');
  assert.equal(readFileSync(path.join(plugin, 'runtime', 'node.exe'), 'utf8'), 'runtime fixture');
});
