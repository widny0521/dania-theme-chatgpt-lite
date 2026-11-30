# ChatGPT 桌面宠物

在 Windows 上用 Node.js 20 或更新版本运行。请使用你自己创作或已获授权的宠物精灵图集。本项目只提供安装器。

```powershell
node .\pets\install.mjs "C:\图片\spritesheet.png" --id my-dania --name "丹妮"
```

程序先校验图集，再把原始文件及 `pet.json` 写入 `%USERPROFILE%\.codex\pets\<id>`。若配置了 `CODEX_HOME`，则使用其中的 `pets` 目录。可用 `--codex-home` 显式指定配置目录。省略 `--id` 和 `--name` 时使用 `dania` 和 `Dania`。同一个安装可以重复执行。如该 ID 下已有其他内容，请指定新的 `--id`。命令仅写入本地文件。

安装后，在 ChatGPT 桌面应用中打开 **设置 → 宠物 → 刷新**，选中宠物。输入 `/pet` 或按 `Win+Alt+P` 可打开浮窗。也可在同一设置页使用 **创建宠物** 启动官方创建流程。[ChatGPT 桌面宠物文档](https://learn.chatgpt.com/docs/pets)

### 图集要求

- 单张透明 PNG 或 WebP，大小上限 20 MiB。Windows 缺少 WebP 解码器时，可使用保留透明通道的 PNG。[Microsoft WIC 编解码器](https://learn.microsoft.com/en-us/windows/win32/wic/native-wic-codecs)
- v2 图集尺寸为 `1536 × 2288`，共 8 列、11 行，每格 `192 × 208`。前 9 行从上到下依次是待机、向右移动、向左移动、挥手、跳跃、失败、等待、工作、检查。每行从最左格开始，分别为 `6、8、8、4、5、8、6、6、6` 帧，多余格子保持全透明。
- v2 最后 2 行共 16 帧，按从左到右、从上到下排列。第 1 帧朝屏幕上方，后续每帧顺时针转过 `22.5°`。
- 旧版 `1536 × 1872` 图集只有前 9 行，安装时登记为 v1。Windows 客户端 `26.1120.6357.0` 的本地加载器校验了这两种尺寸与版本的对应关系。[OpenAI 本地宠物包规范](https://github.com/openai/skills/blob/main/skills/.curated/hatch-pet/references/codex-pet-contract.md)

安装器校验图片是否可解码、尺寸、应有帧及透明空白格。动作和朝向是否正确，需要在桌面宠物中观看确认。
