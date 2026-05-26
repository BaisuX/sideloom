import { randomUUID } from 'node:crypto';
import { DomainEvent, type SideloomEvent, type SourceType } from '@sideloom/shared';

export function createDomainEvent(
  type: string,
  payload: Record<string, unknown>,
  options?: {
    sourceType?: SourceType;
    sourceId?: string;
    correlationId?: string;
    target?: SideloomEvent['target'];
  },
): SideloomEvent {
  return {
    id: `evt_${randomUUID()}`,
    type,
    version: 1,
    occurredAt: new Date().toISOString(),
    source: {
      type: options?.sourceType ?? 'system',
      id: options?.sourceId,
      name: 'sideloom-core',
    },
    correlationId: options?.correlationId,
    target: options?.target,
    payload,
  };
}

export { DomainEvent };
