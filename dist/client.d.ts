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
import { ArgosConfig, ArgosOptions, Event, Decision, BlockStatus, ProxyOptions, ProxyResponse, BlocklistEntry } from './types';
export interface RequestOptions {
    timeout?: number;
    signal?: AbortSignal;
}
export declare class ArgosClient {
    private readonly config;
    private failureCount;
    private lastFailureTime;
    private circuitOpen;
    private eventQueue;
    private queueLock;
    private flushTimer?;
    private readonly DEFAULT_FLUSH_INTERVAL;
    constructor(options: ArgosOptions);
    private detectEnvironmentId;
    getEnvironmentId(): string;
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
}
/**
 * Create an ArgosClient with sensible defaults.
 */
export declare function createClient(options: ArgosOptions): ArgosClient;
export declare const argosClient: typeof ArgosClient;
