---
capability: snapshot-recovery
change-id: add-persistence-recovery
---

# Spec: snapshot-recovery

## ADDED Requirements

### Requirement: REQ-SR-001 快照保存维度
快照MUST按 displayId + kanbanId 维度保存，而非仅 kanbanId。

#### Scenario: 多 Display 各自快照
- Given 两个 Display 显示同一 Kanban
- When Kanban 更新
- Then 为每个 Display 保存独立快照

### Requirement: REQ-SR-002 快照数量限制
每个 displayId + kanbanId 组合 MUST 保留最近 N 条快照（默认 N=3）。

#### Scenario: 超出限制删除旧快照
- Given 某组合已有 3 条快照
- When 保存第 4 条
- Then 删除最旧的 1 条

### Requirement: REQ-SR-003 Display 重连恢复
Display 重连时MUST恢复该 Display 的最新快照。

#### Scenario: 重连恢复自己的内容
- Given Display A 和 Display B 显示不同内容
- When Display A 重连
- Then 恢复 Display A 的最新内容，而非 Display B 的
