# 扫码连接设计

> 日期: 2026-05-30 | 状态: 已实现（2026-06-04 复核）

## 实现情况

| 子项 | 状态 |
|------|------|
| Plugin `displayUrl` 设置字段 | ✅ |
| Plugin QR 码展示（QRModal） | ✅ |
| `qrcode` 依赖 | ✅ |
| Display URL 参数检测 `?pair=1&core=&code=` | ✅ |
| Display CSP 配置 | ❌ 不需要（QR 用 `data:` URI，摄像头权限由 `getUserMedia` 控制） |

当前配对流程要求 Display 端用户手动输入三个字段（配对码、Core 地址、设备名称），操作繁琐、易出错。改为扫码可消除手动输入。

## 方案：URL 扫码 + 浏览器扫描双模式

- Plugin 仪表盘展示实时 QR 码（编码配对 URL）
- 手机系统相机扫码 → 自动打开 Display PWA 完成配对
- Display 网页内置摄像头扫码 → 扫描 Plugin 上的 QR 码完成配对
- 保留手动输入表单作为回退

## QR 码内容

```text
{displayUrl}/?pair=1&core={coreHost}&code={6位配对码}
```

示例：`http://192.168.1.100:30002/?pair=1&core=192.168.1.100:30001&code=523194`

| 参数 | 来源 | 说明 |
|------|------|------|
| `displayUrl` | Plugin 设置新增字段 | Display PWA 部署地址，默认 `http://localhost:30002` |
| `coreHost` | Core 配对 API 返回的 IP | 从 `/api/clients/pair` 返回的 `wsUrl` 中提取 `host:port` |
| `code` | `GET /api/pairing-code` | 当前有效的 6 位配对码 |

## 改动范围

### 1. Plugin（`plugin/src/`）

#### settings.ts
- 新增 `displayUrl` 字段，默认 `"http://localhost:30002"`
- 设置面板新增 "Display 地址" 输入框

#### view.ts
- 仪表盘快捷入口区域展示 QR 码 `<img>`（`data:` URI）
- QR 生成逻辑：从 Core API 获取 `code`，拼接 URL → `qrcode` 库生成 SVG data URI
- 配对码 30 分钟轮换时 QR 同步更新
- 引入依赖：`npm install qrcode`

#### main.ts
- 无需改动（配对流程不变）

### 2. Display（`display/src/`）

#### PairingPage.tsx
- 检测 URL 参数 `?pair=1&core=&code=`：
  - 若存在，跳过手动输入，直接执行配对流程
  - 设备名用默认值（`navigator.userAgent` 提取设备类型）
- 新增"📷 扫码"按钮：
  - 调用 `BarcodeDetector` API 打开后置摄像头
  - 扫描到 QR → 解析 URL → 提取参数 → 自动填充并配对
  - 不支持时降级显示提示"此浏览器不支持摄像头扫码"
- 保留现有手动输入表单（一键切换显示/隐藏）

#### index.html
- 添加 CSP `img-src` 允许 `blob:` 和相机权限（或已有）

### 3. Core（`core/src/`）
- 无需改动

## 依赖

- Plugin：新增 `qrcode` npm 包（~15KB，纯 JS 无原生依赖，esbuild 可打包）
- Display：`BarcodeDetector` API（Chrome 83+ / Edge 83+ / Android 已广泛支持），无需 npm 包

## 回退策略

- Display 扫码接口不可用时 → 显示提示 + 保留手动输入入口
- Plugin QR 生成失败 → 显示"QR 生成失败，请手动输入"文字
- URL 参数任何一项缺失 → 退回正常配对页面