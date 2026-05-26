---
capability: rest-api
change-id: build-core-service-mvp
---

# Spec: rest-api

## ADDED Requirements

### Requirement: REQ-RA-001 MVP REST 接口完备性
The system MUST提供以下 REST 接口。

#### Scenario: 接口列表
- POST /api/devices/pair — 配对设备
- GET /api/devices — 设备列表
- POST /api/kanbans — 创建看板
- PUT /api/kanbans/:id — 更新看板
- DELETE /api/kanbans/:id — 删除看板
- GET /api/kanbans — 看板列表
- GET /api/kanbans/:id — 看板详情
- POST /api/kanbans/:id/push — 推送到设备
- POST /api/push — 快捷推送
- GET /api/push-records/:id — 投递状态

### Requirement: REQ-RA-002 推送请求体
POST /api/push MUST接受 deviceId, format, content, correlationId 参数。

#### Scenario: 快捷推送
- Given 有效鉴权和在线 Display
- When POST /api/push { deviceId, format: "markdown", content: "## 标题" }
- Then 创建临时内容并推送到目标 Display

### Requirement: REQ-RA-003 统一错误格式
所有错误响应MUST使用 `{ error: { code, message, correlationId? } }` 格式。

#### Scenario: 错误响应格式
- Given 任何 API 错误
- When 返回错误
- Then 响应体为 { error: { code: string, message: string } }
