# Sideloom Release 发布流程

## 概述

Sideloom 每次正式 Release 包含四部分产物，需一并打包发布到 Gitee + GitHub Release 页。

## 产物清单

| # | 目录 | 产物 | 说明 |
|---|------|------|------|
| 1 | `core/dist-bin/` | 4 个 Core 二进制 | Linux / Windows / macOS Intel / macOS Apple Silicon |
| 2 | `plugin/` | 3 个文件 | `main.js` + `manifest.json` + `styles.css`（复制到 Obsidian plugins 目录）|
| 3 | `display/dist/` | 整个目录 | HBuilderX 打开此目录打包 APK，也作为 PWA 部署 |
| 4 | 源码 tag | git tag | 标记此版本的源码快照 |

## 发布文件结构

```
release-v1.0.0/
├── sideloom-core-linux-x64           # 91MB
├── sideloom-core-windows-x64.exe     # 94MB
├── sideloom-core-macos-x64           # 66MB
├── sideloom-core-macos-arm64         # 61MB
├── sideloom-plugin/                  # Obsidian 插件（解压到 .obsidian/plugins/sideloom/）
│   ├── main.js
│   ├── manifest.json
│   └── styles.css
└── sideloom-display/                 # HBuilderX 打开此目录 → 打包 APK / PWA 部署
    └── dist/ 的内容...
```

## 发布前检出清单

### 1. 确认所有产物构建成功

```bash
# Core 二进制（需 Bun）
cd core && npm run build:bin && ls -lh dist-bin/
# 预期 4 个文件：linux-x64(91M) + windows-x64(94M) + macos-x64(66M) + macos-arm64(61M)

# Obsidian 插件
cd plugin && npm run build && ls -lh main.js
# 预期 main.js ~78KB

# Display（HBuilderX APK / PWA）
cd display && npm run build && ls dist/
# 预期 dist/ 含 index.html + assets/ + sw.js + icon.png + manifest.json
```

### 2. 打包 Release zip

```bash
# 在项目根目录执行
RELEASE=v1.0.0
mkdir -p release-${RELEASE}
cp core/dist-bin/sideloom-core-* release-${RELEASE}/
cp -r plugin/main.js plugin/manifest.json plugin/styles.css release-${RELEASE}/sideloom-plugin/
cp -r display/dist release-${RELEASE}/sideloom-display/
zip -r sideloom-${RELEASE}.zip release-${RELEASE}/
```

### 3. 用户下载后如何使用

**Obsidian 插件**：
1. 解压 `sideloom-plugin/` 的 3 个文件到 `<vault>/.obsidian/plugins/sideloom/`
2. Obsidian 设置 → 第三方插件 → 启用 Sideloom
3. 默认进入本地模式，仅待办/快捷入口/笔记可用

**Display（手机端）**：
- **HBuilderX 打包 APK**：打开 `sideloom-display/` 目录 → 发行 → 原生 App 云打包
- **PWA 部署**：将 `sideloom-display/` 部署到任意静态服务器（Vercel / Netlify / Nginx）

**Core 二进制（协同模式）**：
- 下载对应平台二进制
- Linux/macOS：`chmod +x sideloom-core-* && ./sideloom-core-*`
- macOS 首次运行：右键 → 打开，或 `xattr -d com.apple.quarantine sideloom-core-*`
- Windows：双击运行，防火墙弹窗点允许
- 然后在 Obsidian 插件设置页开启「协同模式」→ 填入 Core 二进制路径

### 4. 打 Tag + 创建 Release

```bash
# Gitee
git tag v1.0.0
git push origin v1.0.0
# 在 Gitee Release 页上传 sideloom-v1.0.0.zip

# GitHub（镜像）
git push github v1.0.0
# 在 GitHub Release 页上传同一 zip
```

### 5. 更新文档

- `README.md`：下载链接 + 使用方式
- `AGENTS.md`：发布流程章节（即本文档引用）

## 配置域名

| 配置项 | 当前值 | 说明 |
|--------|--------|------|
| 插件默认 Core 地址 | `ws://localhost:30001/ws` | 用户如有自定义地址需在设置页修改 |
| Display 配对默认 Core | 扫码获取 / 手动输入 | 手机需和 Core 同一局域网 |
| HBuilderX AppID | `H5605BF51` | 如需更换签名需同步改 manifest.json |