---
capability: client-registration
change-id: build-core-service-mvp
---

# Spec: client-registration

## ADDED Requirements

### Requirement: REQ-CR-001 设备配对
The system MUST支持通过 pairingToken 完成设备配对，返回 bearer token。

#### Scenario: 扫码配对成功
- Given Core 生成的有效 pairingToken
- When POST /api/devices/pair { pairingToken, deviceName, deviceType }
- Then 返回 200 { deviceId, token, wsUrl }
- And 发出 client.registered 事件

### Requirement: REQ-CR-002 Bearer Token 鉴权
所有 API 请求MUST通过 Authorization: Bearer <token> 鉴权。

#### Scenario: 无 token 请求被拒
- Given 不带 Authorization 头的请求
- When 访问任何 /api/* 路径
- Then 返回 401

### Requirement: REQ-CR-003 Producer 注册
The system MUST支持 Producer/Controller 通过 API token 注册。

#### Scenario: Producer 获取 API token
- Given 管理操作
- When 注册 Producer
- Then 返回 bearer token，role 为 "producer" 或 "controller"
