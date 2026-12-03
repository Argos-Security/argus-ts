/** Single responsibility: ingest one event. Composes metadata
 *  normalization → metadata validation → spec validation → transport →
 *  optional auto-block. */

import type { ArgosConfig } from '../../domain/configuration';
import { BlocklistCache } from '../../domain/caching';
import { CircuitBreaker } from '../../domain/resilience';
import { ArgosCircuitOpenError } from '../../domain/errors';
import { Event, normalizeEventResponse } from '../../domain/models/event';
import { normalizeEventPayload, normalizeMetadata } from '../../domain/events/event-normalizer';
import { Verdict } from '../../domain/models/verdict';
import { validateMetadata } from '../../domain/validation/metadata-validator';
import type { ArgosTransport } from '../../ports/outbound/transport';
import type { Diagnostics } from '../../ports/outbound/diagnostics';
import { ResponseInterpreter } from '../services/response-interpreter';
import { SpecValidationService } from '../services/spec-validation-service';
import type { BlockEntityUseCase } from './block-entity';

interface EnvProvider { get(): string }

export class IngestEventUseCase {
  constructor(
    private config:    ArgosConfig,
    private transport: ArgosTransport,
    private spec:      SpecValidationService,
    private cache:     BlocklistCache,
    private breaker:   CircuitBreaker,
    private block:     BlockEntityUseCase,
    private diag:      Diagnostics,
    private envId:     EnvProvider,
  ) {}

  async execute(
    payload: Record<string, unknown>,
    metadata?: Record<string, string>,
  ): Promise<Event> {
    if (this.breaker.isOpen()) throw new ArgosCircuitOpenError();

    const meta = normalizeMetadata(payload, metadata, this.envId.get());
    validateMetadata(meta);
    // Normalise flat ergonomic events into the v2 parser shape before the
    // request leaves the process; reject client-side when it cannot be built.
    const apiPayload = normalizeEventPayload(payload, meta);
    await this.attachSpecValidation(payload, meta);

    const res = await this.transport.send({
      method:   'POST',
      endpoint: '/api/v1/ingest',
      body:     { payload: apiPayload, metadata: meta },
    });

    if (res.status >= 200 && res.status < 300) this.breaker.recordSuccess();
    else if (res.status >= 500)                this.breaker.recordFailure();

    const data  = ResponseInterpreter.interpretIngest(res);
    const event = normalizeEventResponse(data);

    if (this.config.autoBlockOnBlock && Verdict.isBlock(event.signal ?? undefined)) {
      this.queueAutoBlock(meta);
    }

    return event;
  }

  private async attachSpecValidation(
    payload: Record<string, unknown>,
    meta:    Record<string, string>,
  ): Promise<void> {
    try {
      const ev   = payload.event   as Record<string, unknown> | undefined;
      const data = payload.data    as Record<string, unknown> | undefined;
      const method = ev?.method as string | undefined;
      const path   = ev?.path   as string | undefined;
      if (!method || !path) return;

      const headers = (data?.headers as Record<string, string> | undefined) ?? {};
      const query   = (data?.query   as Record<string, string> | undefined) ?? {};
      const body    = data?.body as unknown;
      const result  = await this.spec.validate(method, path, headers, query, body);
      if (result) meta.sdk_validation = JSON.stringify(result);
    } catch (e) {
      this.diag.warn('Event local spec validation error:', e);
    }
  }

  private queueAutoBlock(meta: Record<string, string>): void {
    const ip  = meta.client_ip;
    const env = meta.env_id ?? this.envId.get();
    if (!ip || !env) return;

    this.cache.set(`ip:${ip}`, true, 'Auto-blocked: BLOCK verdict');

    this.block.blockIP(ip, env, 'Auto-blocked: BLOCK verdict')
      .catch((e) => this.diag.error(`Auto-block failed for IP ${ip}:`, e));
  }
}
