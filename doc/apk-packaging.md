# Display APK 打包指南（HBuilderX）

## 概述

`display/dist/` 是 React SPA 的 Vite 构建产物，已纳入 Git 版本管理。使用 HBuilderX 的 5+ App 模板可将其打包为 Android APK，以独立 App 方式运行在手机上。

## 技术原理

HBuilderX 的 5+ App 本质是用一个原生的 WebView 容器包裹 HTML/JS/CSS 静态资源，通过 HTML5 Plus SDK 提供原生能力桥接。`dist/` 作为标准的 SPA 静态文件，可直接放入 5+ App 项目中。

## 打包步骤

### 1. 确保 dist 为最新

```bash
cd display
npm run build
```

### 2. HBuilderX 创建 5+ App 项目

1. 打开 HBuilderX
2. 文件 → 新建 → 项目
3. 选择 **"5+ App"**（不是 uni-app）
4. 模板选择"空模板"
5. 项目名称填写 `sideloom-display`，选择存放目录

### 3. 覆盖项目文件

将 `display/dist/` 目录下的所有文件复制到 5+ App 项目根目录，覆盖已有的 `index.html`。

```
5+ App 项目根目录/
├── index.html
├── manifest.json          ← HBuilderX 自动生成，可视化编辑
├── assets/
│   ├── index-xxx.js
│   └── index-xxx.css
├── favicon.svg
├── manifest.webmanifest
├── pwa-192.png
├── pwa-512.png
├── registerSW.js
├── sw.js
└── workbox-xxx.js
```

### 4. 配置 manifest.json

`display/dist/manifest.json` 已预配置所需权限，可直接使用，无需修改。

如需在 HBuilderX 中查看：右键 `manifest.json` → **"可视化配置"**。

**已配置的权限及对应功能：**

| 功能 | 5+ SDK 模块 | Android 权限 |
|------|------------|-------------|
| HTTP + WebSocket 通信 | `XMLHttpRequest` | `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` |
| 摄像头扫码配对 | `Camera`, `Barcode` | `CAMERA` (required=false) |
| 屏幕常亮 | `Device` | `WAKE_LOCK` |
| 番茄钟振动提醒 | — | `VIBRATE` |
| 屏幕方向锁定 | `Orientation` | — |
| 本地存储 (配对/设置) | `Storage` | — |
| App 生命周期 | `Events` | — |

> 已移除模板默认的无用权限（联系人、位置、录音、相册、文件系统等），仅保留 Display 实际使用的权限。

### 5. 打包 APK

1. HBuilderX → 菜单栏 "发行" → "原生 App-云打包"
2. Android 证书：可使用 HBuilderX 自动生成的调试证书（正式发布需使用自有证书）
3. 勾选 Android（apk 包）
4. 等待云端打包完成，下载 APK

## 注意事项

### 资源路径

Vite 默认构建使用绝对路径（`/assets/...`），但 5+ App 在 WebView 中加载本地文件时可能存在路径解析问题。建议在 `vite.config.ts` 中将 `base` 改为 `'./'`（相对路径）：

```ts
export default defineConfig({
  base: './',   // 添加此行
  plugins: [...],
  // ...
});
```

重新 `npm run build` 后，`dist/index.html` 中的引用会变为 `./assets/...`，确保 APK 中资源正确加载。

### PWA Service Worker

5+ App 的 WebView 环境不支持 Service Worker（后端进程模型不同），`registerSW.js`、`sw.js`、`workbox-xxx.js` 在 APK 中不会生效。这些文件不会导致错误，但如需极致精简可手动删除。离线缓存由 5+ App 容器的 manifest 缓存策略处理。

### 网络权限

Display 需要与 Core 中转服务通过 WebSocket 通信，必须在 manifest.json 中开启网络权限，否则 App 无法连接局域网内的 Core 服务。

### 调试

- 实机调试：HBuilderX → 运行 → 运行到手机，可在控制台查看日志
- Core 地址：在 Display 的配对页面输入 `http://<电脑IP>:30001`
- 确保手机和电脑在同一局域网