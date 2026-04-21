/**
 * argos Security SDK - Types
 */
interface argosOptions {
    /** Your argos API key */
    apiKey: string;
    /** Base URL of the argos API (default: http://localhost:7656) */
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
interface argosConfig extends Required<argosOptions> {
}
/** Event response from argos API */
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
/** Decision/verdict from argos API */
interface Decision {
    verdict: 'Allow' | 'Block' | 'Pending' | 'allow' | 'block' | 'pending';
    reason?: string;
}
/** Investigation from argos API */
interface Investigation {
    id: string;
    event_id: string;
    status: string;
    created_at: string;
    findings?: Record<string, unknown>;
}
/** Session from argos API */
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
declare class argosError extends Error {
    constructor(message: string);
}
declare class argosAPIError extends argosError {
    statusCode: number;
    response: string;
    constructor(message: string, statusCode: number, response: string);
}
declare class argosAuthenticationError extends argosAPIError {
    constructor(message: string, statusCode: number, response: string);
}
declare class argosRateLimitError extends argosAPIError {
    retryAfter: number;
    constructor(message: string, statusCode: number, response: string, retryAfter: number);
}
declare class argosTimeoutError extends argosError {
    constructor(message: string);
}
declare class argosCircuitOpenError extends argosError {
    constructor(message: string);
}
declare class argosValidationError extends argosError {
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
    argus: ProxySecurityResult;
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
 * argos Security SDK - Core Client
 *
 * Production-ready TypeScript client for argos security API.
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
declare class argosClient {
    private readonly config;
    private failureCount;
    private lastFailureTime;
    private circuitOpen;
    private eventQueue;
    private queueLock;
    constructor(options: argosOptions);
    getConfig(): Required<argosConfig>;
    private getHeaders;
    private isCircuitOpen;
    private recordFailure;
    private recordSuccess;
    private calculateDelay;
    private request;
    private sleep;
    /**
     * Ingest a single event to the argos API.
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
     * Check the health of the argos API.
     */
    healthCheck(): Promise<Record<string, unknown>>;
    /**
     * Check if an IP is blocked in argos.
     */
    isBlocked(ip: string): Promise<{
        blocked: boolean;
        reason: string;
    }>;
    /**
     * Check if a user_id is blocked in argos.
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
     * Proxy a request to a third-party API through argos.
     * Applies security checks (IP/user blocklist) before forwarding.
     */
    proxy(options: ProxyOptions): Promise<ProxyResponse>;
    /**
     * Close the client and release resources.
     */
    close(): void;
}
/**
 * Create an argosClient with sensible defaults.
 */
declare function createClient(options: argosOptions): argosClient;

export { type Decision as D, type Event as E, type Investigation as I, type ProxyOptions as P, type RequestOptions as R, type Session as S, type ProxyResponse as a, type ProxySecurityResult as b, argosAPIError as c, argosAuthenticationError as d, argosCircuitOpenError as e, argosClient as f, argosError as g, type argosOptions as h, argosRateLimitError as i, argosTimeoutError as j, argosValidationError as k, createClient as l, isAllowed as m, isBlocked as n, isPending as o };
