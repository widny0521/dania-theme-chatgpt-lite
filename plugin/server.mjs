import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const manifest = JSON.parse(read("./plugin.json"));
const panel = read("./ui/panel.html")
  .replace("<!-- PANEL_STYLE -->", () => read("./ui/panel.css"))
  .replace("/* PANEL_SCRIPT */", () => read("./ui/panel.js"));

const resource = {
  uri: "ui://dania-theme-chatgpt-lite/panel.html",
  name: "dania-panel",
  title: "达妮娅主题",
  description: "在独立面板中浏览本地图片、播放本地音频。",
  mimeType: "text/html;profile=mcp-app",
};

const openPanel = {
  name: "open_dania_panel",
  title: resource.title,
  description: "打开达妮娅主题面板。",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  _meta: {
    ui: { resourceUri: resource.uri, visibility: ["app"] },
    "openai/ui": { entrypoints: [{ type: "global" }] },
  },
};

const supportedVersions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const send = (id, body) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, ...body }) + "\n");
const sendError = (id, code, message) => send(id, { error: { code, message } });
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function handleRequest({ id, method, params }) {
  switch (method) {
    case "initialize":
      if (typeof params?.protocolVersion !== "string") {
        return sendError(id, -32602, "Missing protocolVersion");
      }
      return send(id, {
        result: {
          protocolVersion: supportedVersions.includes(params.protocolVersion)
            ? params.protocolVersion
            : supportedVersions[0],
          capabilities: {
            tools: {},
            resources: {},
            extensions: { "io.modelcontextprotocol/ui": { mimeTypes: [resource.mimeType] } },
          },
          serverInfo: { name: manifest.name, version: manifest.version },
        },
      });
    case "ping":
      return send(id, { result: {} });
    case "tools/list":
      return send(id, { result: { tools: [openPanel] } });
    case "resources/list":
      return send(id, { result: { resources: [resource] } });
    case "resources/templates/list":
      return send(id, { result: { resourceTemplates: [] } });
    case "resources/read":
      if (typeof params?.uri !== "string") return sendError(id, -32602, "Missing resource URI");
      if (params.uri !== resource.uri) return sendError(id, -32002, "Resource not found");
      return send(id, {
        result: {
          contents: [{
            uri: resource.uri,
            mimeType: resource.mimeType,
            text: panel,
            _meta: { ui: { csp: { connectDomains: [], resourceDomains: [] } } },
          }],
        },
      });
    case "tools/call": {
      if (params?.name !== openPanel.name) return sendError(id, -32602, "Unknown tool");
      const args = params.arguments === undefined ? {} : params.arguments;
      if (!isObject(args) || Object.keys(args).length) {
        return sendError(id, -32602, "The panel tool takes no arguments");
      }
      return send(id, { result: { content: [{ type: "text", text: "达妮娅主题已打开。" }] } });
    }
    default:
      return sendError(id, -32601, "Method not found");
  }
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    sendError(null, -32700, "Invalid JSON");
    continue;
  }
  if (!isObject(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    sendError(null, -32600, "Invalid request");
    continue;
  }
  if (!Object.hasOwn(message, "id")) continue;
  if (typeof message.id !== "string" && typeof message.id !== "number") {
    sendError(null, -32600, "Invalid request ID");
    continue;
  }
  handleRequest(message);
}
