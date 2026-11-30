import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const pluginRoot = fileURLToPath(new URL("../plugin/", import.meta.url));
const rpc = (id, method, params = {}) => ({ jsonrpc: "2.0", id, method, params });
const initialize = rpc(1, "initialize", {
  protocolVersion: "2025-11-25",
  capabilities: {},
  clientInfo: { name: "panel-test", version: "1.0.0" },
});
const initialized = { jsonrpc: "2.0", method: "notifications/initialized" };

function runMcp(...requests) {
  const registry = JSON.parse(readFileSync(resolve(pluginRoot, "mcp.json"), "utf8"));
  assert.match(registry.$schema, /\/mcp\.schema\.json$/);
  const [server] = Object.values(registry.mcpServers);
  assert.equal(server.type, "stdio");

  // Expand the same built-in placeholder the desktop host expands at install time.
  const expandRoot = (value) => value.replaceAll("${PLUGIN_ROOT}", pluginRoot);
  const lines = requests.map((request) => typeof request === "string" ? request : JSON.stringify(request));
  const { status, stdout, stderr, error } = spawnSync(server.command, server.args.map(expandRoot), {
    cwd: expandRoot(server.cwd),
    input: lines.join("\n") + "\n",
    encoding: "utf8",
    timeout: 5000,
    windowsHide: true,
  });
  assert.ifError(error);
  assert.equal(status, 0, stderr);
  assert.equal(stderr, "");
  return stdout.trim().split("\n").map((line) => JSON.parse(line));
}

test("the installed plugin advertises a discoverable global sidebar tool", () => {
  const manifest = JSON.parse(readFileSync(resolve(pluginRoot, "plugin.json"), "utf8"));
  assert.match(manifest.$schema, /\/plugin\.schema\.json$/);
  assert.equal(manifest.name, "dania-theme-chatgpt-lite");
  assert.equal(manifest.extensions["com.openai"].interface.displayName, "达妮娅主题的chatgpt丐版移植");

  const [ready, listed, resources, opened] = runMcp(
    initialize,
    initialized,
    rpc(2, "tools/list"),
    rpc(3, "resources/list"),
    rpc(4, "tools/call", { name: "open_dania_panel", arguments: {} }),
  );
  assert.equal(ready.result.protocolVersion, "2025-11-25");
  assert.equal(ready.result.serverInfo.name, manifest.name);
  assert.equal(ready.result.serverInfo.version, manifest.version);
  assert.deepEqual(ready.result.capabilities.tools, {});
  assert.deepEqual(ready.result.capabilities.resources, {});
  const [tool] = listed.result.tools;
  assert.equal(tool.name, "open_dania_panel");
  assert.equal(tool.title, "达妮娅主题");
  assert.deepEqual(tool._meta["openai/ui"].entrypoints, [{ type: "global" }]);
  assert.equal(resources.result.resources[0].uri, tool._meta.ui.resourceUri);
  assert.equal(opened.id, 4);
  assert.ok(opened.result.content.every(({ type }) => type === "text"));
});

test("the UI resource is self-contained and has separate local controls for images and music", () => {
  const [, response] = runMcp(
    initialize,
    initialized,
    rpc(2, "resources/read", { uri: "ui://dania-theme-chatgpt-lite/panel.html" }),
  );
  const [resource] = response.result.contents;
  assert.equal(resource.mimeType, "text/html;profile=mcp-app");
  assert.deepEqual(resource._meta.ui.csp.connectDomains, []);
  assert.deepEqual(resource._meta.ui.csp.resourceDomains, []);
  assert.match(resource.text, /<html lang="zh-CN">/);
  assert.match(resource.text, /<input[^>]+type="file"[^>]+accept="image\//);
  assert.match(resource.text, /<input[^>]+type="file"[^>]+accept="audio\//);
  assert.match(resource.text, /<audio[^>]+controls/);
  assert.match(resource.text, /prefers-reduced-motion/);
  assert.doesNotMatch(resource.text, /<script[^>]+src=|<link[^>]+stylesheet/);
});

test("bad requests return errors without interfering with valid app discovery", () => {
  const replies = runMcp(
    initialize,
    initialized,
    "{",
    rpc(2, "resources/read", { uri: "file:///unrelated.txt" }),
    rpc(3, "tools/call", { name: "open_dania_panel", arguments: { unused: true } }),
    rpc(4, "ping"),
  );
  assert.deepEqual(replies.map(({ id, error }) => [id, error?.code]), [
    [1, undefined], [null, -32700], [2, -32002], [3, -32602], [4, undefined],
  ]);
});
