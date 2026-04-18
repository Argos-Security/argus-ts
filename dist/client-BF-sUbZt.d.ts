/**
 * Jidar Security SDK - Types
 */
interface JidarOptions {
    /** Your Jidar API key */
    apiKey: string;
    /** Base URL of the Jidar API (default: http://localhost:7656) */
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
}
/** Event response from Jidar API */
interface Event {
    ID: string;
    id?: string;
    event_id?: string;
    SessionID?: string;
    EnvironmentID?: string;
    Time?: string;
    Payload?: Record<string, unknown>;
    Session?: Session;
    Environment?: Record<string, unknown>;
    Decision?: Decision;
    Investigations?: Investigation[];
    verdict?: string;
    signal?: string;
    anomaly_score?: number;
}
/** Decision/verdict from Jidar API */
interface Decision {
    verdict: 'Allow' | 'Block' | 'Pending' | 'allow' | 'block' | 'pending';
    reason?: string;
}
/** Investigation from Jidar API */
interface Investigation {
    id: string;
    event_id: string;
    status: string;
    created_at: string;
    findings?: Record<string, unknown>;
}
/** Session from Jidar API */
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
/** Custom error classes */
declare class JidarError extends Error {
    constructor(message: string);
}
declare class JidarAPIError extends JidarError {
    statusCode: number;
    response: string;
    constructor(message: string, statusCode: number, response: string);
}
declare class JidarAuthenticationError extends JidarAPIError {
    constructor(message: string, statusCode: number, response: string);
}
declare class JidarRateLimitError extends JidarAPIError {
    retryAfter: number;
    constructor(message: string, statusCode: number, response: string, retryAfter: number);
}
declare class JidarTimeoutError extends JidarError {
    constructor(message: string);
}
declare class JidarCircuitOpenError extends JidarError {
    constructor(message: string);
}
declare class JidarValidationError extends JidarError {
    constructor(message: string);
}
/** Decision verdict helpers */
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
    jidar: ProxySecurityResult;
}

/**
 * Jidar Security SDK - Core Client
 *
 * Production-ready TypeScript client for Jidar security API.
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
declare class JidarClient {
    private readonly config;
    private failureCount;
    private lastFailureTime;
    private circuitOpen;
    private eventQueue;
    private queueLock;
    constructor(options: JidarOptions);
    private getHeaders;
    private isCircuitOpen;
    private recordFailure;
    private recordSuccess;
    private calculateDelay;
    private request;
    private sleep;
    /**
     * Ingest a single event to the Jidar API.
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
     * Check the health of the Jidar API.
     */
    healthCheck(): Promise<Record<string, unknown>>;
    /**
     * Check if an IP is blocked in Jidar.
     */
    isBlocked(ip: string): Promise<{
        blocked: boolean;
        reason: string;
    }>;
    /**
     * Check if a user_id is blocked in Jidar.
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
     * Proxy a request to a third-party API through Jidar.
     * Applies security checks (IP/user blocklist) before forwarding.
     */
    proxy(options: ProxyOptions): Promise<ProxyResponse>;
    /**
     * Close the client and release resources.
     */
    close(): void;
}
/**
 * Create a JidarClient with sensible defaults.
 */
declare function createClient(options: JidarOptions): JidarClient;

export { type Decision as D, type Event as E, type Investigation as I, JidarAPIError as J, type ProxyOptions as P, type RequestOptions as R, type Session as S, JidarAuthenticationError as a, JidarCircuitOpenError as b, JidarClient as c, JidarError as d, type JidarOptions as e, JidarRateLimitError as f, JidarTimeoutError as g, JidarValidationError as h, type ProxyResponse as i, type ProxySecurityResult as j, createClient as k, isAllowed as l, isBlocked as m, isPending as n };
