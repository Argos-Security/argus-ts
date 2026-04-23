/**
 * Argos Security SDK - Types
 */
interface ArgosOptions {
    /** Your Argos API key */
    apiKey: string;
    /** Base URL of the Argos API (default: https://argos-api.tachynoix.net) */
    baseURL?: string;
    /** Request timeout in ms (default: 30000) */
    timeout?: number;
    /** Maximum retry attempts (default: 3) */
    maxRetries?: number;
    /** Retry strategy (default: exponential) */
    retryStrategy?: 'none' | 'linear' | 'exponential';
    /** Base delay for exponential backoff in ms (default: 500) */
    retryBaseDelay?: number;
    /** Maximum delay cap in ms (default: 30000) */
    retryMaxDelay?: number;
    /** Add jitter to prevent thundering herd (default: true) */
    retryJitter?: boolean;
    /** Failures before circuit opens (default: 5) */
    circuitBreakerThreshold?: number;
    /** Seconds before circuit attempts reset (default: 60) */
    circuitBreakerTimeout?: number;
    /** Event queue size (default: 1000) */
    queueSize?: number;
    /** Automatically block IP when ingest returns BLOCK verdict (default: false) */
    autoBlockOnBlock?: boolean;
    /** TTL in ms for auto-blocked IPs (default: 3600000 = 1 hour) */
    autoBlockTTL?: number;
    /** Trusted proxies CIDR ranges for IP extraction */
    trustedProxies?: string[];
}
interface ArgosConfig extends Required<ArgosOptions> {
}
/** Event response from Argos API */
interface Event {
    id?: string;
    event_id?: string;
    session_id?: string;
    environment_id?: string;
    time?: string;
    payload?: Record<string, unknown>;
    session?: Session;
    environment?: Record<string, unknown>;
    decision?: Decision;
    investigations?: Investigation[];
    verdict?: string;
    signal?: string;
    anomaly_score?: number;
}
/** Decision/verdict from Argos API */
interface Decision {
    verdict: 'Allow' | 'Block' | 'Pending' | 'allow' | 'block' | 'pending';
    reason?: string;
}
/** Investigation from Argos API */
interface Investigation {
    id: string;
    event_id: string;
    status: string;
    created_at: string;
    findings?: Record<string, unknown>;
}
/** Session from Argos API */
interface Session {
    id: string;
    identity_id: string;
    environment_id: string;
    started_at: string;
    ended_at?: string;
    user_agent?: string;
    ip_address?: string;
}
/** Result of an access check */
interface BlockStatus {
    ip_blocked: boolean;
    ip_reason: string;
    user_blocked: boolean;
    user_reason: string;
    blocked: boolean;
    block_reason: string;
}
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
    constructor(message: string);
}
declare class ArgosValidationError extends ArgosError {
    constructor(message: string);
}
declare function isAllowed(decision: Decision): boolean;
declare function isBlocked(decision: Decision): boolean;
declare function isPending(decision: Decision): boolean;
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
/** Blocklist entry from API */
interface BlocklistEntry {
    id: string;
    type: 'ip' | 'user';
    value: string;
    reason: string;
    blocked_at: string;
    expires_at: string | null;
    environment_id: string;
}

/**
 * Argos Security SDK - Core Client
 *
 * Production-ready TypeScript client for Argos security API.
 * Features:
 * - Retry with exponential backoff and jitter
 * - Circuit breaker pattern
 * - Event queue for offline resilience
 * - Connection pooling
 */

interface RequestOptions {
    timeout?: number;
    signal?: AbortSignal;
}
declare class ArgosClient {
    private readonly config;
    private failureCount;
    private lastFailureTime;
    private circuitOpen;
    private eventQueue;
    private queueLock;
    constructor(options: ArgosOptions);
    getConfig(): Required<ArgosConfig>;
    private getHeaders;
    private isCircuitOpen;
    private recordFailure;
    private recordSuccess;
    private calculateDelay;
    private request;
    private sleep;
    /**
     * Ingest a single event to the Argos API.
     */
    ingest(payload: Record<string, unknown>, metadata?: Record<string, string>): Promise<Event>;
    /**
     * Ingest multiple events in a single batch request.
     */
    ingestBatch(payloads: Record<string, unknown>[], metadata?: Record<string, string>[]): Promise<Event[]>;
    /**
     * Get the decision/verdict for an event.
     */
    getDecision(eventId: string): Promise<Decision>;
    /**
     * Queue an event for later processing.
     * Useful for high-throughput scenarios.
     */
    queueEvent(payload: Record<string, unknown>, metadata?: Record<string, string>): void;
    /**
     * Flush all queued events to the API.
     */
    flushQueue(): Promise<Event[]>;
    /**
     * Check the health of the Argos API.
     */
    healthCheck(): Promise<Record<string, unknown>>;
    /**
     * Check if an IP is blocked in Argos.
     */
    isBlocked(ip: string): Promise<{
        blocked: boolean;
        reason: string;
    }>;
    /**
     * Check if a user_id is blocked in Argos.
     */
    isUserBlocked(userId: string): Promise<{
        blocked: boolean;
        reason: string;
    }>;
    /**
     * Check if an IP or user_id is blocked.
     */
    checkAccess(ip?: string, userId?: string): Promise<BlockStatus>;
    /**
     * Get all blocklist entries.
     */
    getBlocklist(): Promise<BlocklistEntry[]>;
    /**
     * Block an IP address.
     */
    blockIP(ip: string, environmentId: string, reason?: string): Promise<BlocklistEntry>;
    /**
     * Block a user.
     */
    blockUser(userId: string, environmentId: string, reason?: string): Promise<BlocklistEntry>;
    /**
     * Remove an entry from the blocklist.
     */
    unblock(entryId: string): Promise<void>;
    /**
     * Proxy a request to a third-party API through Argos.
     * Applies security checks (IP/user blocklist) before forwarding.
     */
    proxy(options: ProxyOptions): Promise<ProxyResponse>;
    /**
     * Close the client and release resources.
     */
    close(): void;
}
/**
 * Create an ArgosClient with sensible defaults.
 */
declare function createClient(options: ArgosOptions): ArgosClient;
declare const argosClient: typeof ArgosClient;

export { ArgosAPIError as A, type Decision as D, type Event as E, type Investigation as I, type ProxyOptions as P, type RequestOptions as R, type Session as S, ArgosAuthenticationError as a, ArgosCircuitOpenError as b, ArgosClient as c, type ArgosConfig as d, ArgosError as e, type ArgosOptions as f, ArgosRateLimitError as g, ArgosTimeoutError as h, ArgosValidationError as i, type ProxyResponse as j, type ProxySecurityResult as k, argosClient as l, createClient as m, isAllowed as n, isBlocked as o, isPending as p };
