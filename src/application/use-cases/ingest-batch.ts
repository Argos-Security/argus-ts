/** Ingest a batch of events. */

import type { ArgosConfig } from '../../domain/configuration';
import { normalizeEventPayload, normalizeMetadata } from '../../domain/events/event-normalizer';
import { Event, normalizeEventResponse } from '../../domain/models/event';
import { Verdict } from '../../domain/models/verdict';
import { validateMetadata } from '../../domain/validation/metadata-validator';
import type { ArgosTransport } from '../../ports/outbound/transport';
import type { Diagnostics } from '../../ports/outbound/diagnostics';
import { ResponseInterpreter } from '../services/response-interpreter';
import type { BlockEntityUseCase } from './block-entity';

interface EnvProvider { get(): string }

export class IngestBatchUseCase {
  constructor(
    private config:    ArgosConfig,
    private transport: ArgosTransport,
    private block:     BlockEntityUseCase,
    private diag:      Diagnostics,
    private envId:     EnvProvider,
    private cache?:    { set(key: string, blocked: boolean, reason: string | null): void },
  ) {}

  async execute(
    payloads: Record<string, unknown>[],
    metadatas?: Record<string, string>[],
  ): Promise<Event[]> {
    const packets = payloads.map((p, i) => {
      const meta = normalizeMetadata(p, metadatas?.[i], this.envId.get());
      validateMetadata(meta);
      return { payload: normalizeEventPayload(p, meta), metadata: meta };
    });

    const res  = await this.transport.send({
      method:   'POST',
      endpoint: '/api/v1/ingest/batch',
      body:     { events: packets },
    });
    const data = ResponseInterpreter.interpret(res);
    const arr  = Array.isArray(data) ? data : ((data as { events?: unknown[] }).events ?? []);

    return (arr as Record<string, unknown>[]).map((r, i) => {
      const ev = normalizeEventResponse(r);
      const packet = packets[i];
      if (this.config.autoBlockOnBlock && packet && Verdict.isBlock(ev.signal ?? undefined)) {
        const m = packet.metadata;
        if (m.client_ip && m.env_id) {
          this.cache?.set(`ip:${m.client_ip}`, true, 'Auto-blocked: BLOCK batch verdict');
          this.block.blockIP(m.client_ip, m.env_id, 'Auto-blocked: BLOCK batch verdict')
            .catch((e) => this.diag.error('Batch auto-block failed:', e));
        }
      }
      return ev;
    });
  }
}
