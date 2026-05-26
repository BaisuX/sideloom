export type ClientRole = 'producer' | 'display' | 'controller' | 'observer';

export type ClientKind =
  | 'obsidian'
  | 'web'
  | 'cli'
  | 'mcp'
  | 'sdk'
  | 'mobile'
  | 'tablet'
  | 'browser-display';

export type ClientStatus = 'online' | 'offline' | 'revoked';

export type SideloomClient = {
  id: string;
  name: string;
  kind: ClientKind;
  role: ClientRole;
  capabilities: string[];
  token: string;
  status: ClientStatus;
  lastSeenAt: string;
  createdAt: string;
};
