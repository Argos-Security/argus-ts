/**
 * SDK configuration. Pure data — no I/O, no side effects.
 */
interface ArgosOptions {
    /** Your Argos API key (required) */
    apiKey: string;
    /** Base URL of the Argos API (default: https://api.argossecops.com) */
    baseURL?: string;
    /** Request timeout in ms (default: 30000) */
    timeout?: number;
    /** Maximum retry attempts (default: 3) */
    maxRetries?: number;
    /** Retry strategy (default: 'exponential') */
    retryStrategy?: 'none' | 'linear' | 'exponential';
    /** Base delay for backoff in ms (default: 500) */
    retryBaseDelay?: number;
    /** Maximum delay cap in ms (default: 30000) */
    retryMaxDelay?: number;
    /** Add jitter to prevent thundering herd (default: true) */
    retryJitter?: boolean;
    /** Failures before circuit opens (default: 5) */
    circuitBreakerThreshold?: number;
    /** Ms before circuit attempts reset (default: 60000) */
    circuitBreakerTimeout?: number;
    /** Event queue size (default: 1000) */
    queueSize?: number;
    /** Auto-flush interval in ms (default: 5000, 0 disables) */
    flushInterval?: number;
    /** Automatically block IP when ingest returns BLOCK verdict (default: false) */
    autoBlockOnBlock?: boolean;
    /** TTL in ms for auto-blocked IPs (default: 3600000) */
    autoBlockTTL?: number;
    /** Trusted proxies CIDR ranges */
    trustedProxies?: string[];
    /** Environment ID — auto-detected via /api/v1/me if absent */
    environmentId?: string;
    /** OpenAPI spec cache TTL ms (default: 3600000) */
    specCacheTtl?: number;
    /** Blocklist cache TTL ms (default: 60000) */
    blocklistCacheTtl?: number;
}
type ArgosConfig = Required<ArgosOptions>;
interface ProxyOptions {
    url: string;
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
    headers?: Record<string, string>;
    body?: unknown;
}
interface ProxySecurityResult {
    verdict: 'allow' | 'block';
    reason?: string;
    client_ip: string;
    blocked: boolean;
}
interface ProxyResponse {
    status: number;
    headers: Record<string, string>;
    body: unknown;
    argos: ProxySecurityResult;
}

interface DecisionData {
    verdict: string;
    reason?: string;
}

/** Event + related data shapes. */

interface EventData {
    id?: string;
    event_id?: string;
    session_id?: string;
    environment_id?: string;
    time?: string;
    payload?: Record<string, unknown>;
    session?: Session;
    environment?: Record<string, unknown>;
    decision?: DecisionData;
    investigations?: Investigation[];
    signal?: string;
    anomaly_score?: number;
}
declare class Event {
    readonly id: string | null;
    readonly eventId: string | null;
    readonly sessionId: string | null;
    readonly environmentId: string | null;
    readonly time: string | null;
    readonly payload: Record<string, unknown> | null;
    readonly session: Session | null;
    readonly environment: Record<string, unknown> | null;
    readonly decision: DecisionData | null;
    readonly investigations: Investigation[] | null;
    readonly signal: string | null;
    readonly anomalyScore: number | null;
    constructor(data: EventData);
    /** Normalised verdict — checks signal, then decision.verdict, then 'pending'. */
    get verdict(): string;
    get eventType(): string;
}
interface Session {
    id: string;
    identity_id: string;
    environment_id: string;
    started_at: string;
    ended_at?: string;
    user_agent?: string;
    ip_address?: string;
}
interface Investigation {
    id: string;
    event_id: string;
    status: string;
    created_at: string;
    findings?: Record<string, unknown>;
}

/** Aggregate of IP + user blocklist lookups for a single access check. */
interface BlockStatus {
    ip_blocked: boolean;
    ip_reason: string;
    user_blocked: boolean;
    user_reason: string;
    blocked: boolean;
    block_reason: string;
}
/** A single Argos blocklist entry. */
interface BlocklistEntry {
    id: string;
    type: 'ip' | 'user';
    value: string;
    reason: string;
    blocked_at: string;
    expires_at: string | null;
    environment_id: string;
}

/** Outbound port for diagnostics. Host apps may swap in any logger
 *  (pino, winston, …) without touching SDK code. */
interface Diagnostics {
    info(message: string, ...args: unknown[]): void;
    warn(message: string, ...args: unknown[]): void;
    error(message: string, ...args: unknown[]): void;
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

interface SDKValidationViolation {
    type: string;
    field?: string;
    message: string;
    severity: number;
}
interface SDKValidationResult {
    valid: boolean;
    route_matched: boolean;
    matched_path?: string;
    violations: SDKValidationViolation[];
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

export { ArgosClient as A };
