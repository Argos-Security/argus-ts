import { S as SDKValidationResult, f as ArgosOptions, A as ArgosConfig, E as Event, B as BlockStatus, a as BlocklistEntry, P as ProxyOptions, m as ProxyResponse } from './types-CK4IzT3c.cjs';

/** Outbound port for diagnostics. Host apps may swap in any logger
 *  (pino, winston, …) without touching SDK code. */
interface Diagnostics {
    info(message: string, ...args: unknown[]): void;
    warn(message: string, ...args: unknown[]): void;
    error(message: string, ...args: unknown[]): void;
}
/** Default — forwards to console.* with an `[Argos-SDK]` prefix. */
declare class ConsoleDiagnostics implements Diagnostics {
    info(m: string, ...a: unknown[]): void;
    warn(m: string, ...a: unknown[]): void;
    error(m: string, ...a: unknown[]): void;
}
/** No-op — useful in tests. */
declare class NullDiagnostics implements Diagnostics {
    info(): void;
    warn(): void;
    error(): void;
}

/** Outbound transport port: how the application layer talks to the
 *  Argos gateway. Default adapter is [[FetchArgosTransport]]; tests
 *  supply in-memory implementations. */
interface TransportRequest {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
    endpoint: string;
    body?: Record<string, unknown> | unknown[];
    query?: Record<string, string>;
    extraHeaders?: Record<string, string>;
}
interface TransportResponse {
    status: number;
    body: string;
    retryAfterSecs?: number;
}
interface ArgosTransport {
    send(request: TransportRequest): Promise<TransportResponse>;
}
declare function isSuccess(r: TransportResponse): boolean;

/** Outbound port: where the SDK obtains the OpenAPI document. */
interface SpecSource {
    /** Returns the raw OpenAPI document, or `null` when unavailable.
     *  Implementations should NOT throw — callers treat null as
     *  "validator inactive". */
    fetch(): Promise<string | null>;
}

/** Outbound port for time. Lets tests advance "now" without sleeping. */
interface Clock {
    /** Milliseconds since epoch (Date.now()). */
    now(): number;
}
declare class SystemClock implements Clock {
    now(): number;
}

/** Application service: cached OpenAPI document + delegation to the
 *  pure [[OpenApiValidator]]. Fails open. */

declare class SpecValidationService {
    private source;
    private ttlMs;
    private clock;
    private diag;
    private spec;
    private lastFetch;
    constructor(source: SpecSource, ttlMs?: number, clock?: Clock, diag?: Diagnostics);
    get isLoaded(): boolean;
    get lastFetchMs(): number;
    get pathCount(): number;
    /** Eagerly fetch the spec. Swallows errors. */
    initialize(): Promise<void>;
    /** Validate a single outbound request. Returns null when spec is not
     *  loaded (callers treat as "validation skipped"). */
    validate(method: string, path: string, headers: Record<string, string>, query: Record<string, string>, body?: unknown): Promise<SDKValidationResult | null>;
    private ensureFresh;
    private fetchAndLoad;
}

/** Composition root + facade. Wires every domain piece and use case
 *  behind a single, friendly surface for host apps and middlewares. */

interface ArgosClientPorts {
    transport?: ArgosTransport;
    specSource?: SpecSource;
    clock?: Clock;
    diagnostics?: Diagnostics;
}
declare class ArgosClient {
    private readonly config;
    private readonly env;
    private readonly transport;
    private readonly spec;
    private readonly ingestEvent;
    private readonly ingestBatchUc;
    private readonly checkAccessUc;
    private readonly blockUc;
    private readonly decisionUc;
    private readonly detectEnvUc;
    private readonly healthUc;
    private readonly queue;
    private readonly diag;
    private bootstrap?;
    constructor(options: ArgosOptions, ports?: ArgosClientPorts);
    /** Async builder (kept for backwards compat). */
    static create(options: ArgosOptions, ports?: ArgosClientPorts): Promise<ArgosClient>;
    initialize(): Promise<void>;
    getConfig(): ArgosConfig;
    getEnvironmentId(): string;
    getEnvironmentIdOrEmpty(): string;
    specValidator(): SpecValidationService;
    ingest: (p: Record<string, unknown>, m?: Record<string, string>) => Promise<Event>;
    ingestBatch: (p: Record<string, unknown>[], m?: Record<string, string>[]) => Promise<Event[]>;
    getDecision: (id: string) => Promise<{
        verdict: string;
        reason: string;
    }>;
    queueEvent: (p: Record<string, unknown>, m?: Record<string, string>) => void;
    flushQueue: () => Promise<Event[]>;
    isBlocked: (ip: string) => Promise<{
        blocked: boolean;
        reason: string;
    }>;
    isUserBlocked: (uid: string) => Promise<{
        blocked: boolean;
        reason: string;
    }>;
    checkAccess: (ip?: string, uid?: string) => Promise<BlockStatus>;
    getBlocklist: () => Promise<BlocklistEntry[]>;
    blockIP: (ip: string, env: string, r?: string) => Promise<BlocklistEntry>;
    blockUser: (uid: string, env: string, r?: string) => Promise<BlocklistEntry>;
    unblock: (id: string) => Promise<void>;
    healthCheck: () => Promise<Record<string, unknown>>;
    proxy(options: ProxyOptions): Promise<ProxyResponse>;
    /** Stops the background flush timer (idempotent). */
    close(): void;
}
declare function createClient(options: ArgosOptions, ports?: ArgosClientPorts): Promise<ArgosClient>;
declare function createClientSync(options: ArgosOptions, ports?: ArgosClientPorts): ArgosClient;
declare const argosClient: typeof ArgosClient;

export { type ArgosTransport as A, type Clock as C, type Diagnostics as D, NullDiagnostics as N, SpecValidationService as S, type TransportRequest as T, type TransportResponse as a, type SpecSource as b, ArgosClient as c, type ArgosClientPorts as d, ConsoleDiagnostics as e, SystemClock as f, argosClient as g, createClient as h, createClientSync as i, isSuccess as j };
