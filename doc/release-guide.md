# Sideloom Release 发布流程

## 概述

Sideloom 每次正式 Release 包含三部分独立产物，上传到 Gitee + GitHub Release 页：

- **插件**：打包为 zip（用户可直接在 Obsidian 社区插件页或手动安装）
- **移动端**：Display 构建产物目录（HBuilderX 打开此目录打包 APK，或部署为 PWA）
- **Core 二进制**：按平台独立分发，非 zip 打包

## 当前小版本

- **Plugin**：`v1.1.0`
- **本次范围**：Obsidian Plugin 本地体验、知识库首页、PARA 演示仓库、待办二层子任务和关联文档短标签。
- **Display/Core**：本次未变更协议和运行时能力；Display 子任务展示与回写仍在后续路线中。

## 产物清单

| # | 产物 | 来源 | 说明 |
|---|------|------|------|
| 1 | `sideloom-plugin-vX.Y.Z.zip` | `plugin/` 3 个文件 | `main.js` + `manifest.json` + `styles.css`，解压到 `<vault>/.obsidian/plugins/sideloom/` |
| 2 | `display/dist/` | `display/dist/` 整个目录（纳入 Git，不在 release-assets 中） | HBuilderX 打开 `display/dist/` → 发行 → 原生 App 云打包为 APK；也可部署为 PWA |
| 3 | 4 个 Core 二进制 | `core/dist-bin/` | Linux x64 / Windows x64 / macOS x64 / macOS ARM64，用户按需下载单个文件 |

## 发布前构建

```bash
# Display（手机端）
cd display && npm run build
# 产物：dist/（纳入 Git，HBuilderX 直接打开此目录打包 APK）

# Plugin（Obsidian 插件 zip）
cd plugin && npm run build
# 产物：main.js + manifest.json + styles.css → 打包为 sideloom-plugin-vX.Y.Z.zip

# Core 二进制（需 Bun，仅当前平台可交叉编译）
cd core && npm run build:bin
# 产物：dist-bin/sideloom-core-*（注意：Windows 上无法交叉编译 Linux/macOS 目标，
# 需在对应平台分别构建）
```

## 构建约束

- **Core 二进制**：Bun 交叉编译受限于当前 OS。Windows 只能构建 `bun-windows-x64`，Linux/macOS 目标需在对应平台执行 `npm run build:bin:linux` / `npm run build:bin:mac`
- **Plugin**：`npm run build` 同时执行 `tsc -noEmit` 类型检查 + esbuild 打包，构建失败时不会输出 `main.js`

## 发布步骤

### 1. 收集产物到 release-assets/

```bash
# 在项目根目录执行
RELEASE=v1.1.0
mkdir -p release-assets

# 插件 zip
cd plugin && npm run build
cd .. && Compress-Archive -LiteralPath @("plugin/main.js","plugin/manifest.json","plugin/styles.css") -DestinationPath "release-assets/sideloom-plugin-${RELEASE}.zip"

# Display 目录
# display/dist/ 纳入 Git 版本管理，Release 时直接使用仓库中的 dist/
git add -f display/dist/

# Core 二进制（各平台分别构建后收集）
cp core/dist-bin/sideloom-core-* release-assets/
```

### 2. 上传到 Release 页

```bash
git tag v1.1.0
git push origin v1.1.0

# Gitee Release 页上传 release-assets/ 中所有文件：
#   - sideloom-plugin-v1.1.0.zip
#   - sideloom-core-windows-x64.exe
#   - sideloom-core-linux-x64
#   - sideloom-core-macos-x64
#   - sideloom-core-macos-arm64
#
# display/dist/ 已纳入 Git，随源码 tag 一起发布，无需单独上传

# GitHub Release 页同上传
git push github v1.1.0
```

### 3. 用户下载后如何使用

**Obsidian 插件**：
1. 下载 `sideloom-plugin-vX.Y.Z.zip`
2. 解压 3 个文件到 `<vault>/.obsidian/plugins/sideloom/`
3. Obsidian 设置 → 第三方插件 → 启用 Sideloom
4. 默认进入本地模式，仅待办/快捷入口/笔记可用

**Display（手机端）**：
- **HBuilderX 打包 APK**：下载 `sideloom-display-vX.Y.Z/` 目录 → HBuilderX 打开 → 发行 → 原生 App 云打包
- **PWA 部署**：将目录部署到任意静态服务器（Vercel / Netlify / Nginx）

**Core 二进制（协同模式）**：
- 下载对应平台二进制
- Linux/macOS：`chmod +x sideloom-core-* && ./sideloom-core-*`
- macOS 首次运行：右键 → 打开，或 `xattr -d com.apple.quarantine sideloom-core-*`
- Windows：双击运行，防火墙弹窗点允许
- 然后在 Obsidian 插件设置页开启「协同模式」→ 填入 Core 二进制路径（或使用插件内置的 managed 模式自动启动）

### 4. 更新文档

- `README.md`：下载链接 + 使用方式

## 配置域名

| 配置项 | 当前值 | 说明 |
|--------|--------|------|
| 插件默认 Core 地址 | `ws://localhost:30001/ws` | 用户如有自定义地址需在设置页修改 |
| Display 配对默认 Core | 扫码获取 / 手动输入 | 手机需和 Core 同一局域网 |
| HBuilderX AppID | `H5605BF51` | 如需更换签名需同步改 manifest.json |
