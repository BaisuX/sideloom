---
capability: web-admin-panel
change-id: add-multi-kanban-management
---

# Spec: web-admin-panel

## ADDED Requirements

### Requirement: REQ-WAP-001 管理面板鉴权
Web 管理面板MUST使用 Controller API token（role=controller）鉴权。

#### Scenario: 管理面板登录
- Given 有效的 Controller token
- When 访问管理面板
- Then 可查看和管理所有资源

### Requirement: REQ-WAP-002 设备管理页面
管理面板MUST提供设备列表和管理操作。

#### Scenario: 查看设备列表
- Given 已配对的设备
- When 访问设备页面
- Then 显示设备名称、类型、状态、最后在线时间
- And 可执行吊销操作

### Requirement: REQ-WAP-003 看板管理页面
管理面板MUST提供看板 CRUD 和手动推送操作。

#### Scenario: 管理看板
- Given 看板列表
- When 访问看板页面
- Then 可创建、编辑、删除看板
- And 可手动推送到指定 Display

### Requirement: REQ-WAP-004 订阅管理页面
管理面板MUST提供 Display ↔ Kanban 绑定界面。

#### Scenario: 创建订阅
- Given 管理面板
- When 选择 Display 和 Kanban 创建订阅
- Then 可选择模式（pinned/rotation/on_demand）

### Requirement: REQ-WAP-005 投递状态页面
管理面板MUST显示推送记录和状态。

#### Scenario: 查看投递记录
- Given 推送历史
- When 访问投递页面
- Then 显示推送记录，可按状态筛选
