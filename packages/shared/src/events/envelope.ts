export type SourceType =
  | 'obsidian'
  | 'mcp'
  | 'sdk'
  | 'web'
  | 'cli'
  | 'backend'
  | 'mobile'
  | 'system';

export type SideloomEvent = {
  id: string;
  type: string;
  version: number;
  occurredAt: string;
  source: {
    type: SourceType;
    id?: string;
    name?: string;
  };
  actor?: {
    type: 'user' | 'agent' | 'service';
    id?: string;
  };
  correlationId?: string;
  causationId?: string;
  target?: {
    deviceId?: string;
    kanbanId?: string;
    pushRecordId?: string;
  };
  payload: Record<string, unknown>;
  auth?: {
    scopes?: string[];
  };
};
