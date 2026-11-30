const find = (id) => document.getElementById(id);
const imagePicker = find("images");
const galleryImage = find("gallery-image");
const galleryStatus = find("gallery-status");
const galleryNav = find("gallery-nav");
const trackPicker = find("tracks");
const trackStatus = find("track-status");
const trackControls = find("player-controls");
const trackSelectLabel = find("track-select-label");
const trackSelect = find("track-select");
const audio = find("track-audio");
const record = find("record");
const recordSymbol = find("record-symbol");
const mib = 1024 ** 2;

const imageTypes = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
  webp: "image/webp", gif: "image/gif", avif: "image/avif",
};
const trackTypes = {
  mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg",
  aac: "audio/aac", flac: "audio/flac", opus: "audio/ogg", webm: "audio/webm",
};

let images = [];
let imageIndex = 0;
let imageLoad = 0;
let tracks = [];
let trackLoad = 0;

function collectFiles(picker, types, count, maxMib, title) {
  const selected = Array.from(picker.files);
  picker.value = "";
  const supported = Object.values(types);
  const files = [];
  const issues = [];
  for (const file of selected) {
    const extension = file.name.split(".").at(-1).toLowerCase();
    const mime = supported.includes(file.type)
      ? file.type
      : Object.hasOwn(types, extension) && types[extension];
    if (mime && file.size > 0 && file.size <= maxMib * mib) {
      files.push({ file, mime });
    }
  }
  if (files.length < selected.length) issues.push("已跳过格式不受支持、为空或超过 " + maxMib + " MB 的文件");
  if (files.length > count) issues.push("最多保留 " + count + " " + title);
  return { files: files.slice(0, count), issue: issues.join("；") };
}

function readUrl({ file, mime }) {
  // MCP's iframe CSP permits data: sources for images and media.
  // Read only the selected item and keep it in this document.
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result));
    reader.addEventListener("error", () => reject(reader.error));
    reader.readAsDataURL(file.type === mime ? file : new Blob([file], { type: mime }));
  });
}

async function showImage(index, issue = "") {
  imageIndex = (index + images.length) % images.length;
  const sequence = ++imageLoad;
  const item = images[imageIndex];
  galleryStatus.textContent = "正在读取图片…";
  try {
    const url = await readUrl(item);
    const candidate = new Image();
    candidate.src = url;
    await candidate.decode();
    if (sequence !== imageLoad) return;
    galleryImage.src = url;
    galleryImage.alt = item.file.name;
    galleryImage.hidden = false;
    const position = (imageIndex + 1) + " / " + images.length;
    galleryStatus.textContent = [position, item.file.name, issue].filter(Boolean).join(" · ");
  } catch {
    if (sequence !== imageLoad) return;
    galleryImage.hidden = true;
    galleryImage.removeAttribute("src");
    galleryStatus.textContent = "无法读取图片 · " + item.file.name;
  }
}

imagePicker.addEventListener("change", () => {
  const { files, issue } = collectFiles(imagePicker, imageTypes, 5, 15, "张图片");
  if (!files.length) {
    if (issue) galleryStatus.textContent = issue;
    return;
  }
  images = files;
  galleryNav.hidden = images.length < 2;
  showImage(0, issue);
});
find("previous-image").addEventListener("click", () => showImage(imageIndex - 1));
find("next-image").addEventListener("click", () => showImage(imageIndex + 1));

function updateRecord() {
  const playing = !audio.paused && !audio.ended;
  record.toggleAttribute("data-playing", playing);
  record.setAttribute("aria-label", playing ? "暂停" : "播放");
  recordSymbol.textContent = playing ? "Ⅱ" : "▶";
}

async function loadTrack(index, issue = "") {
  const sequence = ++trackLoad;
  const item = tracks[index];
  record.disabled = true;
  audio.hidden = true;
  audio.removeAttribute("src");
  audio.load();
  updateRecord();
  trackStatus.textContent = "正在读取音频…";
  try {
    const url = await readUrl(item);
    if (sequence !== trackLoad) return;
    audio.src = url;
    trackStatus.textContent = [item.file.name, issue].filter(Boolean).join(" · ");
  } catch {
    if (sequence === trackLoad) trackStatus.textContent = "无法读取音频 · " + item.file.name;
  }
}

trackPicker.addEventListener("change", () => {
  const { files, issue } = collectFiles(trackPicker, trackTypes, 2, 30, "首音频");
  if (!files.length) {
    if (issue) trackStatus.textContent = issue;
    return;
  }
  tracks = files;
  trackSelect.replaceChildren(...tracks.map(({ file }, index) => new Option(file.name, String(index))));
  trackControls.hidden = false;
  trackSelectLabel.hidden = tracks.length < 2;
  loadTrack(0, issue);
});

trackSelect.addEventListener("change", () => loadTrack(Number(trackSelect.value)));
audio.addEventListener("loadedmetadata", () => {
  record.disabled = false;
  audio.hidden = false;
});
audio.addEventListener("error", () => {
  if (!audio.error || !audio.hasAttribute("src")) return;
  record.disabled = true;
  audio.hidden = true;
  trackStatus.textContent = "无法播放此音频 · " + tracks[Number(trackSelect.value)].file.name;
});
for (const event of ["play", "pause", "ended", "emptied"]) {
  audio.addEventListener(event, updateRecord);
}
record.addEventListener("click", async () => {
  if (!audio.paused) {
    audio.pause();
    return;
  }
  const sequence = trackLoad;
  try {
    await audio.play();
  } catch {
    if (sequence === trackLoad) trackStatus.textContent = "无法播放此音频";
  }
});

// MCP Apps UI handshake. Only lifecycle and theme messages cross the iframe boundary.
if (window.parent !== window) {
  const post = (body) => window.parent.postMessage({ jsonrpc: "2.0", ...body }, "*");
  const initializeId = "dania-panel-initialize";
  let connected = false;
  const applyTheme = (context) => {
    const theme = context?.theme;
    if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  };

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.data?.jsonrpc !== "2.0") return;
    const { method, id, params, result } = event.data;
    if (!connected && id === initializeId && result) {
      connected = true;
      applyTheme(result.hostContext);
      post({ method: "ui/notifications/initialized" });
    }
    if (!connected) return;
    if (method === "ui/notifications/host-context-changed") applyTheme(params);
    if (method === "ui/resource-teardown") {
      ++imageLoad;
      ++trackLoad;
      audio.pause();
    }
    if ((method === "ui/resource-teardown" || method === "ping") && id !== undefined) {
      post({ id, result: {} });
    }
  });

  post({
    id: initializeId,
    method: "ui/initialize",
    params: {
      protocolVersion: "2026-01-26",
      appInfo: { name: "dania-theme-chatgpt-lite", version: "0.1.0" },
      appCapabilities: { availableDisplayModes: ["fullscreen"] },
    },
  });
}
