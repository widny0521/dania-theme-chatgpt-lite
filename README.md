# 达妮娅主题的chatgpt丐版移植

把 [xcw520/dsh-dania-theme](https://github.com/xcw520/dsh-dania-theme) 的浅色和深色配色带到 Windows 版 ChatGPT，并在客户端里加一个同配色的 CG 和音乐面板。

## 一键部署

需要新版 Windows ChatGPT 桌面客户端。GitHub Release 的 Windows x64 在线 ZIP 可以直接双击部署。系统缺少 Node.js 20+ 时，安装器会从 Node.js 官方站下载固定版本并校验 SHA-256。使用 GitHub 源码 ZIP 或 Git 克隆时，需要系统已有 [Node.js 20 或更高版本](https://nodejs.org/)。先打开一次 ChatGPT，以便初始化本地配置。企业工作区可能限制本地插件。

1. 从 [GitHub Releases](https://github.com/widny0521/dania-theme-chatgpt-lite/releases/latest) 下载 Windows ZIP，解压到任意目录。
2. 双击 `deploy.cmd`。它会把插件复制到本地应用数据目录，并用随 ChatGPT 安装的 Codex CLI 注册插件市场和安装插件。
3. 启动器会复制深色主题文本并打开 ChatGPT 设置。在 **外观 → 深色主题 → 导入** 中粘贴确认。浅色主题在 `theme/dania-light.theme.txt`，可复制到浅色主题的导入框。
4. 如果侧栏没有出现 **达妮娅主题**，重启 ChatGPT，在桌面端 **Work 或 Codex → 插件** 检查 **达妮娅主题的chatgpt丐版移植** 是否启用。打开侧栏面板就可以选择本地 CG 图片或音频文件。

可在终端执行 `./deploy.cmd --light`，使用浅色主题。执行 `./deploy.cmd --no-open` 时，脚本会跳过剪贴板和设置页面。

## 桌宠

准备你有权使用的 ChatGPT 桌宠精灵图后，可以在部署时一起安装。

```powershell
./deploy.cmd --pet 'C:\你的路径\spritesheet.webp'
```

打开 **设置 → 宠物**，刷新后选择新桌宠。支持原生格式和尺寸说明见 [桌宠安装指南](pets/README.md)。

## 客户端支持范围

- 外观主题调整背景、文字和强调色。ChatGPT 要求用户在客户端内确认主题导入。[桌面外观设置](https://learn.chatgpt.com/docs/reference/settings#appearance)
- 插件面板支持选择本地图片和音轨，导入的媒体仅在当前面板会话内有效。面板与主界面隔离，桌面版没有公开的插件接口可替换聊天壁纸、修改布局或在客户端启动时自动播放 CG。[插件界面文档](https://developers.openai.com/plugins/build/chatgpt-ui) · [侧栏扩展](https://developers.openai.com/plugins/build/extensions#sidebar-apps)
- 原生桌宠通过客户端的宠物设置启用，悬浮显示和活动状态由客户端处理。[桌面宠物文档](https://learn.chatgpt.com/docs/pets)

安装器使用官方本地插件命令。**更新或重装前请从系统托盘完全退出 ChatGPT**，接着解压新版并运行 `deploy.cmd`。正在运行的插件可能占用缓存中的文件。卸载可在客户端插件页面完成，也可运行 `codex plugin remove dania-theme-chatgpt-lite@dania-theme-chatgpt-lite`，随后用 `codex plugin marketplace remove dania-theme-chatgpt-lite` 取消注册市场。[本地插件市场文档](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli)

## 开发和测试

运行 `npm test`。项目使用 Node.js 内置模块，安装包无需执行 `npm install`。Windows x64 在线包使用 `distribution/deploy-online.cmd` 作为外层引导。下载运行时后，安装目录下的 `runtime/` 附带官方二进制文件及其许可证。[Node.js v24.22.3 官方构建](https://nodejs.org/dist/v24.22.3/)

## 版权

非商业同人项目。配色源自 xcw520 的 [dsh-dania-theme](https://github.com/xcw520/dsh-dania-theme)，原项目基于 Dreamlands5115 的 `dsh-mornye`。ChatGPT 插件和安装代码采用 MIT 许可证。达妮娅和《鸣潮》的相关权利归库洛游戏及相应权利人所有。公开包提供本地导入入口和原创抽象背景，游戏原版立绘、音轨、语音和表情素材未随包分发。[版权说明](NOTICE.md)
