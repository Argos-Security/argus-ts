/** Composition root + facade. Wires every domain piece and use case
 *  behind a single, friendly surface for host apps and middlewares. */

import { mergeDefaults, type ArgosConfig, type ArgosOptions, type ProxyOptions, type ProxyResponse } from '../domain/configuration';
import { BlocklistCache } from '../domain/caching';
import { CircuitBreaker } from '../domain/resilience';
import type { Event } from '../domain/models/event';
import type { BlocklistEntry, BlockStatus } from '../domain/models/blocklist';
import { FetchArgosTransport } from '../adapters/http/fetch-transport';
import { FetchSpecSource } from '../adapters/http/fetch-spec-source';
import { ConsoleDiagnostics, type Diagnostics } from '../ports/outbound/diagnostics';
import type { ArgosTransport, TransportRequest } from '../ports/outbound/transport';
import type { SpecSource } from '../ports/outbound/spec-source';
import { SystemClock, type Clock } from '../ports/outbound/clock';
import { SpecValidationService } from '../application/services/spec-validation-service';
import { ResponseInterpreter } from '../application/services/response-interpreter';
import {
  IngestEventUseCase, IngestBatchUseCase, CheckAccessUseCase, BlockEntityUseCase,
  GetDecisionUseCase, DetectEnvironmentUseCase, HealthCheckUseCase, EventQueueUseCase,
} from '../application/use-cases';

export interface ArgosClientPorts {
  transport?:    ArgosTransport;
  specSource?:   SpecSource;
  clock?:        Clock;
  diagnostics?:  Diagnostics;
}

export class ArgosClient {
  private readonly config:       ArgosConfig;
  private readonly env:          { value: string };
  private readonly transport:    ArgosTransport;
  private readonly spec:         SpecValidationService;
  private readonly ingestEvent:  IngestEventUseCase;
  private readonly ingestBatchUc: IngestBatchUseCase;
  private readonly checkAccessUc: CheckAccessUseCase;
  private readonly blockUc:      BlockEntityUseCase;
  private readonly decisionUc:   GetDecisionUseCase;
  private readonly detectEnvUc:  DetectEnvironmentUseCase;
  private readonly healthUc:     HealthCheckUseCase;
  private readonly queue:        EventQueueUseCase;
  private readonly diag:         Diagnostics;
  private bootstrap?:            Promise<void>;

  constructor(options: ArgosOptions, ports: ArgosClientPorts = {}) {
    this.config = mergeDefaults(options);
    this.env    = { value: this.config.environmentId };
    this.diag   = ports.diagnostics ?? new ConsoleDiagnostics();

    const clock   = ports.clock ?? new SystemClock();
    const breaker = new CircuitBreaker(
      { threshold: this.config.circuitBreakerThreshold, timeout: this.config.circuitBreakerTimeout },
      clock,
    );
    const cache   = new BlocklistCache(this.config.blocklistCacheTtl, clock);

    const envProvider = { get: () => this.env.value };

    this.transport = ports.transport ?? new FetchArgosTransport(this.config, breaker, envProvider, this.diag);
    const specSource = ports.specSource ?? new FetchSpecSource(this.transport);

    this.spec        = new SpecValidationService(specSource, this.config.specCacheTtl, clock, this.diag);
    this.blockUc     = new BlockEntityUseCase(this.transport);
    this.ingestBatchUc = new IngestBatchUseCase(this.config, this.transport, this.blockUc, this.diag, envProvider, cache);
    this.ingestEvent = new IngestEventUseCase(
      this.config, this.transport, this.spec, cache, breaker,
      this.blockUc, this.diag, envProvider,
    );
    this.checkAccessUc = new CheckAccessUseCase(this.transport, cache, breaker);
    this.decisionUc    = new GetDecisionUseCase(this.transport);
    this.detectEnvUc   = new DetectEnvironmentUseCase(
      this.transport,
      (id) => { this.env.value = id; this.config.environmentId = id; },
      () => this.env.value,
      this.diag,
    );
    this.healthUc      = new HealthCheckUseCase(this.transport);
    this.queue         = new EventQueueUseCase(this.config, this.ingestBatchUc, this.diag);

    if (this.config.queueSize > 0) this.queue.start();

    // Fire-and-forget bootstrap — parity with Go/C#/Dart/Rust SDKs.
    // Kept as a promise so `initialize()` awaits the same request instead of
    // firing a duplicate `GET /api/v1/me`.
    if (!this.env.value) this.bootstrap = this.detectEnvUc.execute().catch(() => {});
    this.spec.initialize().catch(() => {});
  }

  /** Async builder (kept for backwards compat). */
  static async create(options: ArgosOptions, ports?: ArgosClientPorts): Promise<ArgosClient> {
    const c = new ArgosClient(options, ports);
    await c.initialize();
    return c;
  }

  async initialize(): Promise<void> {
    if (this.bootstrap) await this.bootstrap;
    if (!this.env.value) this.bootstrap = this.detectEnvUc.execute().catch(() => {});
    if (this.bootstrap) await this.bootstrap;
  }

  getConfig(): ArgosConfig            { return this.config; }
  getEnvironmentId(): string          { return this.env.value; }
  getEnvironmentIdOrEmpty(): string {
    if (!this.env.value) this.detectEnvUc.execute().catch(() => {});
    return this.env.value;
  }
  specValidator(): SpecValidationService { return this.spec; }

  ingest      = (p: Record<string, unknown>, m?: Record<string, string>) => this.ingestEvent.execute(p, m);
  ingestBatch = (p: Record<string, unknown>[], m?: Record<string, string>[]) => this.ingestBatchUc.execute(p, m);
  getDecision = (id: string) => this.decisionUc.execute(id);

  queueEvent  = (p: Record<string, unknown>, m?: Record<string, string>) => this.queue.enqueue(p, m);
  flushQueue  = (): Promise<Event[]> => this.queue.flush();

  isBlocked     = (ip: string)       => this.checkAccessUc.isIpBlocked(ip);
  isUserBlocked = (uid: string)      => this.checkAccessUc.isUserBlocked(uid);
  checkAccess   = (ip?: string, uid?: string): Promise<BlockStatus> => this.checkAccessUc.checkAccess(ip, uid);

  getBlocklist = (): Promise<BlocklistEntry[]> => this.blockUc.list();
  blockIP      = (ip: string, env: string, r?: string) => this.blockUc.blockIP(ip, env, r);
  blockUser    = (uid: string, env: string, r?: string) => this.blockUc.blockUser(uid, env, r);
  unblock      = (id: string) => this.blockUc.unblock(id);

  healthCheck = () => this.healthUc.execute();

  async proxy(options: ProxyOptions): Promise<ProxyResponse> {
    const req: TransportRequest = {
      method:   'POST',
      endpoint: '/api/v1/proxy',
      body:     { url: options.url, method: options.method, headers: options.headers ?? {}, body: options.body },
    };
    const res = await this.transport.send(req);
    return ResponseInterpreter.interpret(res) as unknown as ProxyResponse;
  }

  /** Stops the background flush timer (idempotent). */
  close(): void { this.queue.stop(); }
}

export async function createClient(options: ArgosOptions, ports?: ArgosClientPorts): Promise<ArgosClient> {
  const c = new ArgosClient(options, ports);
  await c.initialize();
  return c;
}

export function createClientSync(options: ArgosOptions, ports?: ArgosClientPorts): ArgosClient {
  return new ArgosClient(options, ports);
}

export const argosClient = ArgosClient;
