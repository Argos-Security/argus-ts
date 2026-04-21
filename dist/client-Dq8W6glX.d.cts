/**
 * Argus Security SDK - Types
 */
interface ArgusOptions {
    /** Your Argus API key */
    apiKey: string;
    /** Base URL of the Argus API (default: http://localhost:7656) */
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
interface ArgusConfig extends Required<ArgusOptions> {
}
/** Event response from Argus API */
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
/** Decision/verdict from Argus API */
interface Decision {
    verdict: 'Allow' | 'Block' | 'Pending' | 'allow' | 'block' | 'pending';
    reason?: string;
}
/** Investigation from Argus API */
interface Investigation {
    id: string;
    event_id: string;
    status: string;
    created_at: string;
    findings?: Record<string, unknown>;
}
/** Session from Argus API */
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
declare class ArgusError extends Error {
    constructor(message: string);
}
declare class ArgusAPIError extends ArgusError {
    statusCode: number;
    response: string;
    constructor(message: string, statusCode: number, response: string);
}
declare class ArgusAuthenticationError extends ArgusAPIError {
    constructor(message: string, statusCode: number, response: string);
}
declare class ArgusRateLimitError extends ArgusAPIError {
    retryAfter: number;
    constructor(message: string, statusCode: number, response: string, retryAfter: number);
}
declare class ArgusTimeoutError extends ArgusError {
    constructor(message: string);
}
declare class ArgusCircuitOpenError extends ArgusError {
    constructor(message: string);
}
declare class ArgusValidationError extends ArgusError {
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
 * Argus Security SDK - Core Client
 *
 * Production-ready TypeScript client for Argus security API.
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
declare class ArgusClient {
    private readonly config;
    private failureCount;
    private lastFailureTime;
    private circuitOpen;
    private eventQueue;
    private queueLock;
    constructor(options: ArgusOptions);
    getConfig(): Required<ArgusConfig>;
    private getHeaders;
    private isCircuitOpen;
    private recordFailure;
    private recordSuccess;
    private calculateDelay;
    private request;
    private sleep;
    /**
     * Ingest a single event to the Argus API.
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
     * Check the health of the Argus API.
     */
    healthCheck(): Promise<Record<string, unknown>>;
    /**
     * Check if an IP is blocked in Argus.
     */
    isBlocked(ip: string): Promise<{
        blocked: boolean;
        reason: string;
    }>;
    /**
     * Check if a user_id is blocked in Argus.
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
     * Proxy a request to a third-party API through Argus.
     * Applies security checks (IP/user blocklist) before forwarding.
     */
    proxy(options: ProxyOptions): Promise<ProxyResponse>;
    /**
     * Close the client and release resources.
     */
    close(): void;
}
/**
 * Create an ArgusClient with sensible defaults.
 */
declare function createClient(options: ArgusOptions): ArgusClient;

export { ArgusAPIError as A, type Decision as D, type Event as E, type Investigation as I, type ProxyOptions as P, type RequestOptions as R, type Session as S, ArgusAuthenticationError as a, ArgusCircuitOpenError as b, ArgusClient as c, ArgusError as d, type ArgusOptions as e, ArgusRateLimitError as f, ArgusTimeoutError as g, ArgusValidationError as h, type ProxyResponse as i, type ProxySecurityResult as j, createClient as k, isAllowed as l, isBlocked as m, isPending as n };
