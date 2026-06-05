# Sideloom v1.0.0

将闲置手机/平板转化为 Obsidian 的第二块屏幕，实时展示待办清单、笔记内容和番茄钟。

```
Obsidian 插件(读/写 .md) ──WebSocket──> Core(纯中转) ──WebSocket──> 手机/平板(展示)
```

---

## 下载

| 产物 | 文件 | 大小 | 说明 |
|------|------|------|------|
| Obsidian 插件 | `sideloom-plugin-v1.0.0.zip` | 39 KB | 解压到 `<vault>/.obsidian/plugins/sideloom/` |
| Android 移动端 | `sideloom-display-v1.0.0.apk` | 8.5 MB | 直接安装到 Android 手机/平板 |
| Core 后端 (Windows) | `sideloom-core-windows-x64.exe` | 94 MB | 协同模式需要，双击运行 |

> macOS / Linux Core 二进制暂未提供，可从源码构建：`cd core && npm run build:bin`

---

## 功能

| 功能 | 说明 |
|------|------|
| 待办清单管理 | 多任务清单（工作/生活/学习），筛选（全部/未完成/今天/明天/最近7天），排序（默认/优先级/截止日期），拖拽排序 |
| 手机端同步展示 | WebSocket 实时推送，双向同步——手机点击完成任务自动写回 Obsidian |
| 笔记推送 | 推送当前编辑器或搜索选择任意 .md 笔记到手机端，完整 Markdown 渲染 |
| 时间卡片 | 模拟时钟 + 数字钟（含秒数）+ 公历/农历日期 |
| 番茄钟 | 专注/休息自动切换，自定义时长，完成通知+震动，进度环 SVG |
| 主题同步 | 自动跟随 Obsidian 深色/浅色主题，CSS 变量同步 |
| 扫码连接 | 插件生成配对 QR 码，手机相机扫码或 Display 内摄像头扫码即连 |
| PWA 支持 | 可安装到手机桌面，离线缓存 |

---

## 安装与使用

### 1. 安装 Obsidian 插件

1. 下载 `sideloom-plugin-v1.0.0.zip`
2. 解压 3 个文件到 `<你的vault>/.obsidian/plugins/sideloom/`
3. Obsidian 设置 → 第三方插件 → 启用 Sideloom
4. **默认进入本地模式**，仅待办/快捷入口/笔记可用

### 2. 安装 Android 移动端

1. 下载 `sideloom-display-v1.0.0.apk`
2. 传输到 Android 手机并安装（允许"未知来源"安装）
3. 打开 Sideloom App

### 3. 启用协同模式（可选）

如需手机端同步展示，需要启动 Core 后端：

**方式一：手动启动 Core**
1. 下载 `sideloom-core-windows-x64.exe`
2. 双击运行（防火墙弹窗点允许），默认端口 30001
3. 在 Obsidian 插件设置页打开「协同模式」开关

**方式二：插件自动管理**
1. 在插件设置页填写 Core 二进制路径
2. 勾选「加载时自动启动」
3. 打开「协同模式」开关

### 4. 配对连接

1. Obsidian 侧边栏打开 Sideloom 面板 → 快捷入口点击「扫码连接」→ 弹出 QR 码
2. 手机打开 Sideloom App → 点击「扫码连接」扫描 QR 码
3. 或手动输入 Core 地址（如 `192.168.1.100:30001`）和配对码

---

## 系统要求

| 组件 | 要求 |
|------|------|
| Obsidian 插件 | Obsidian ≥ 1.5.0，桌面端 |
| Android 移动端 | Android 5.0+，摄像头（扫码需要） |
| Core 后端 | Windows x64（当前），Node.js 20+（源码运行） |
| 网络 | 手机与 Core 需在同一局域网 |

---

## 已知问题

| 问题 | 说明 |
|------|------|
| 旧 Android WebView 白屏 | HUAWEI nova 3e 等旧设备可能白屏，待后续兼容 |
| Core 仅提供 Windows 二进制 | macOS / Linux 需从源码构建 |
| 扫码需摄像头权限 | 无摄像头设备可手动输入配对码 |

---

## 校验

```
sideloom-plugin-v1.0.0.zip   SHA256: 860B2B7AAF504F90B612C3CA47807B0310F83044A8F87BD789BF7812511F4D26
sideloom-display-v1.0.0.apk   SHA256: EAD7568B42B4BD6435643F355CFE426AFB626613159F71D0BD52B42FEA7ED9E5
sideloom-core-windows-x64.exe SHA256: 3B9B334E3EF3BAC3724BCB283AE4B68C1592647A4ABF1E687CAF3FF25255A50E
```

---

## 源码

https://github.com/Baisu/sideloom

---

## 技术栈

| 模块 | 运行时 | 语言 | 框架 |
|------|--------|------|------|
| Core | Node.js 20+ | TypeScript 5.5 | ws 8.18 |
| Plugin | Obsidian API 1.7 | TypeScript 5.5 | esbuild |
| Display | 浏览器 | TypeScript 5.8 | React 19 + Vite 6 |
