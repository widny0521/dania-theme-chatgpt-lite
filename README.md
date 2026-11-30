# 达妮娅主题的chatgpt丐版移植

面向 Windows 版 ChatGPT 桌面客户端的同人移植。公开版包含浅色和深色主题、侧栏本地相册和唱片机，以及 ChatGPT 原生桌宠图集安装器。

## 移植来源

上游项目是 xcw520 为 DeepSeek Harness（DSH）制作的《达妮娅·虚质界面》（dsh-dania）。本项目参考了上游 v1.0.0 的配色和功能设计。[源仓库 xcw520/dsh-dania-theme](https://github.com/xcw520/dsh-dania-theme) · [参考的上游提交 e69ace3](https://github.com/xcw520/dsh-dania-theme/tree/e69ace38ff6fc21d0ca6dec0cd3dcacd502bca30)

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

## 公开版缺少的原版功能

- **开机 CG 和语音**。原版会在启动时随机播放全屏 CG 动画、角色语音和字幕。公开版的侧栏相册支持手动浏览本地图片。
- **主界面细节**。原版的 CG 壁纸、达妮娅侧栏头像和思考台词尚未移植。ChatGPT 主题可通过客户端设置导入背景色、文字色和强调色。[桌面外观设置](https://learn.chatgpt.com/docs/reference/settings#appearance) · [插件界面文档](https://developers.openai.com/plugins/build/chatgpt-ui)
- **达妮娅动态桌宠和悬浮球**。公开版缺少原版 20 套动态表情、点击和工作事件对应的语音、余额与用量气泡，以及独立的系统级置顶悬浮球。桌宠安装器接收现成的 ChatGPT 图集，当前不支持直接导入或转换 DSH 的分立动图。[桌宠导入说明](pets/README.md)
- **原版曲库和在线找歌**。原版随附的两首角色曲以及哔哩哔哩搜索、试听和下载功能尚未移植。唱片机支持播放本地音频。相册和唱片机选择的文件只在当前面板会话有效。
- **小游戏和辅助功能**。公开版缺少「拉海洛方块」小游戏、休息提醒、专注模式、授权提示音和一键重启或退出 DSH。

原版 CG、立绘、动态表情、语音和角色曲未随公开包分发。[版权说明](NOTICE.md)

## 更新和卸载

安装器使用官方本地插件命令。**更新或重装前请从系统托盘完全退出 ChatGPT**，接着解压新版并运行 `deploy.cmd`。正在运行的插件可能占用缓存中的文件。卸载可在客户端插件页面完成，也可运行 `codex plugin remove dania-theme-chatgpt-lite@dania-theme-chatgpt-lite`，随后用 `codex plugin marketplace remove dania-theme-chatgpt-lite` 取消注册市场。[本地插件市场文档](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli)

## 开发和测试

运行 `npm test`。项目使用 Node.js 内置模块，安装包无需执行 `npm install`。Windows x64 在线包使用 `distribution/deploy-online.cmd` 作为外层引导。下载运行时后，安装目录下的 `runtime/` 附带官方二进制文件及其许可证。[Node.js v24.22.3 官方构建](https://nodejs.org/dist/v24.22.3/)

## 版权

非商业同人项目。配色源自 xcw520 的 [dsh-dania-theme](https://github.com/xcw520/dsh-dania-theme)，原项目基于 Dreamlands5115 的 `dsh-mornye`。ChatGPT 插件和安装代码采用 MIT 许可证。达妮娅和《鸣潮》的相关权利归库洛游戏及相应权利人所有。公开包提供本地导入入口和原创抽象背景，游戏原版立绘、音轨、语音和表情素材未随包分发。[版权说明](NOTICE.md)
