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
declare class Decision {
    readonly verdict: string;
    readonly reason: string;
    constructor(data: DecisionData);
    get isAllowed(): boolean;
    get isBlocked(): boolean;
    get isPending(): boolean;
    toDict(): DecisionData;
    static fromAPI(data: {
        verdict?: string;
        reason?: string;
    }): Decision;
}
declare function isAllowed(d: Decision): boolean;
declare function isBlocked(d: Decision): boolean;
declare function isPending(d: Decision): boolean;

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
/** Parse a raw API response into an [[Event]] with all field aliases mapped. */
declare function normalizeEventResponse(data: Record<string, unknown>): Event;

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

/** Argos SDK error hierarchy. */
declare class ArgosError extends Error {
    constructor(message: string);
}
declare class ArgosAPIError extends ArgosError {
    statusCode: number;
    response: string;
    constructor(message: string, statusCode: number, response: string);
}
declare class ArgosAuthenticationError extends ArgosAPIError {
    constructor(message: string, statusCode: number, response: string);
}
declare class ArgosRateLimitError extends ArgosAPIError {
    retryAfter: number;
    constructor(message: string, statusCode: number, response: string, retryAfter: number);
}
declare class ArgosTimeoutError extends ArgosError {
    constructor(message: string);
}
declare class ArgosCircuitOpenError extends ArgosError {
    constructor(message?: string);
}
declare class ArgosValidationError extends ArgosError {
    statusCode?: number;
    response?: string;
    constructor(message: string, statusCode?: number, response?: string);
}
declare class ArgosQueueFullError extends ArgosError {
    constructor(message?: string);
}

export { type ArgosConfig as A, type BlockStatus as B, Decision as D, Event as E, type Investigation as I, type ProxyOptions as P, type SDKValidationResult as S, type BlocklistEntry as a, ArgosAPIError as b, ArgosAuthenticationError as c, ArgosCircuitOpenError as d, ArgosError as e, type ArgosOptions as f, ArgosQueueFullError as g, ArgosRateLimitError as h, ArgosTimeoutError as i, ArgosValidationError as j, type DecisionData as k, type EventData as l, type ProxyResponse as m, type ProxySecurityResult as n, type SDKValidationViolation as o, type Session as p, isAllowed as q, isBlocked as r, isPending as s, normalizeEventResponse as t };
