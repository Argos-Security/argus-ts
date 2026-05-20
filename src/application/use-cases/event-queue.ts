/** In-memory event queue with bounded size + auto-flush timer. */

import type { ArgosConfig } from '../../domain/configuration';
import type { Event } from '../../domain/models/event';
import type { Diagnostics } from '../../ports/outbound/diagnostics';
import type { IngestBatchUseCase } from './ingest-batch';

interface Entry {
  payload:  Record<string, unknown>;
  metadata: Record<string, string>;
}

export class EventQueueUseCase {
  private queue: Entry[] = [];
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private config: ArgosConfig,
    private batch:  IngestBatchUseCase,
    private diag:   Diagnostics,
  ) {}

  start(): void {
    if (this.config.flushInterval > 0) {
      this.timer = setInterval(() => {
        this.flush().catch((e) => this.diag.error('Auto-flush error:', e));
      }, this.config.flushInterval);
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  enqueue(payload: Record<string, unknown>, metadata?: Record<string, string>): void {
    if (this.queue.length >= this.config.queueSize) {
      this.diag.warn('Event queue full, dropping oldest event');
      this.queue.shift();
    }
    this.queue.push({ payload, metadata: metadata ?? {} });
  }

  async flush(): Promise<Event[]> {
    if (this.queue.length === 0) return [];
    const drained  = this.queue.slice();
    this.queue.length = 0;
    try {
      return await this.batch.execute(
        drained.map((e) => e.payload),
        drained.map((e) => e.metadata),
      );
    } catch (e) {
      this.diag.warn('Queue flush failed:', e);
      return [];
    }
  }
}
