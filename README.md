# 轻启 Glint

<img src="src/Glint.App/Assets/glint.svg" width="64" height="64" alt="Glint 图标">

Glint 是一款免费的 Windows 小工具：**用拼音找应用，按空格看文件。**

**[下载 Windows x64 便携版](https://github.com/VieVibe/Glint/releases/latest/download/Glint-win-x64.zip)** · [版本记录与校验文件](https://github.com/VieVibe/Glint/releases)

支持 Windows 10（2004 及以上）和 Windows 11，需 x64 系统。完整解压 ZIP 后运行 `Glint.exe`，无需安装，也不用另装 .NET。

## 两个快捷键

- **`Alt + Space` 找应用**：输入中文、英文、拼音或首字母，例如 `wx` 查找微信；用方向键选择，回车启动。快捷键被占用时，可从托盘打开设置，改用 `Ctrl + Alt + Space`。
- **`Space` 看文件**：在资源管理器或桌面选中文件，按空格预览，再按空格或 `Esc` 关闭。支持常见图片、PDF、Markdown、源代码和部分 Office 文件；Excel 为只读单元格预览。

## 开发

Glint 使用 C#、.NET 10 和 WPF。SDK 版本见 [`global.json`](global.json)。

```powershell
.\scripts\dev.ps1 run
.\scripts\dev.ps1 check
```

[项目说明](docs/project-brief.md) · [开发与验证记录](docs/development-status.md) · [MIT 许可证](LICENSE) · [第三方声明](THIRD-PARTY-NOTICES.md)
