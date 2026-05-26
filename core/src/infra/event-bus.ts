import type { SideloomEvent } from '@sideloom/shared';
import { logger } from './logger.js';

type EventHandler = (event: SideloomEvent) => void;

export class EventBus {
  private readonly handlers = new Map<string, Set<EventHandler>>();

  subscribe(type: string, handler: EventHandler): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set());
    }
    this.handlers.get(type)!.add(handler);
    return () => this.unsubscribe(type, handler);
  }

  unsubscribe(type: string, handler: EventHandler): void {
    this.handlers.get(type)?.delete(handler);
  }

  publish(event: SideloomEvent): void {
    logger.debug('event.published', { type: event.type, id: event.id });
    const specific = this.handlers.get(event.type);
    specific?.forEach((h) => h(event));
    const wildcard = this.handlers.get('*');
    wildcard?.forEach((h) => h(event));
  }
}

export const eventBus = new EventBus();
