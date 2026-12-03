import { C as Clock, S as SpecValidationService, A as ArgosTransport, D as Diagnostics, T as TransportRequest, a as TransportResponse, b as SpecSource, c as ArgosClient } from './client-FfqH5FXR.cjs';
export { d as ArgosClientPorts, e as ConsoleDiagnostics, N as NullDiagnostics, f as SystemClock, g as argosClient, h as createClient, i as createClientSync, j as isSuccess } from './client-FfqH5FXR.cjs';
import { S as SDKValidationResult, A as ArgosConfig, E as Event, B as BlockStatus, a as BlocklistEntry } from './types-CK4IzT3c.cjs';
export { b as ArgosAPIError, c as ArgosAuthenticationError, d as ArgosCircuitOpenError, e as ArgosError, f as ArgosOptions, g as ArgosQueueFullError, h as ArgosRateLimitError, i as ArgosTimeoutError, j as ArgosValidationError, d as CircuitOpenError, D as Decision, k as DecisionData, l as EventData, I as Investigation, P as ProxyOptions, m as ProxyResponse, n as ProxySecurityResult, o as SDKValidationViolation, p as Session, q as isAllowed, r as isBlocked, s as isPending, t as normalizeEventResponse } from './types-CK4IzT3c.cjs';
import { RequestHandler } from 'express';
import * as fastify from 'fastify';
import { Context, Next } from 'koa';

/** Normalized verdict constants returned by the Argos gateway. */
declare const VERDICT_ALLOW = "allow";
declare const VERDICT_BLOCK = "block";
declare const VERDICT_PENDING = "pending";
declare const VERDICT_FLAG = "flag";
declare const Verdict: {
    ALLOW: string;
    BLOCK: string;
    PENDING: string;
    FLAG: string;
    isBlock: (raw?: string | null) => boolean;
};

/** Single source of truth for the SDK version string.
 *
 *  Must match `package.json` — `test/version.test.ts` fails the build if it
 *  drifts. Keep the value in plain form (no `v` prefix). */
declare const SDK_VERSION = "1.2.1";

/** Pure state machine: counts consecutive failures, opens after `threshold`
 *  hits, auto-resets after `timeout`. */

interface CircuitBreakerConfig {
    threshold: number;
    timeout: number;
}
declare class CircuitBreaker {
    config: CircuitBreakerConfig;
    private clock;
    private failureCount;
    private lastFailureTime;
    private circuitOpen;
    constructor(config?: CircuitBreakerConfig, clock?: Clock);
    isOpen(): boolean;
    recordSuccess(): void;
    recordFailure(): void;
    get failureCountValue(): number;
    reset(): void;
}

/** Computes the delay before retry attempt N. Pure — no I/O. */
type RetryStrategyType = 'none' | 'linear' | 'exponential';
declare enum RetryStrategy {
    NONE = "none",
    EXPONENTIAL = "exponential",
    LINEAR = "linear"
}
interface RetryConfig {
    strategy: RetryStrategy | RetryStrategyType;
    baseDelay: number;
    maxDelay: number;
    jitter: boolean;
    maxRetries: number;
}
declare class RetryCalculator {
    config: RetryConfig;
    constructor(config: RetryConfig);
    calculateDelay(attempt: number): number;
}
declare function calculateDelay(attempt: number, strategy?: RetryStrategy, baseDelay?: number, maxDelay?: number, jitter?: boolean): number;

/** In-memory TTL cache of blocklist lookups. Time is read via [[Clock]]
 *  so tests can skip forward without sleeping. */

declare class BlocklistCache {
    ttlMs: number;
    private clock;
    private entries;
    constructor(ttlMs: number, clock?: Clock);
    get(key: string): {
        blocked: boolean;
        reason: string | null;
    } | null;
    set(key: string, blocked: boolean, reason: string | null): void;
    clear(): void;
}

/** Parsed, ready-to-use OpenAPI document. Built once via `parse` from
 *  the raw envelope returned by the gateway, then consumed by
 *  [[OpenApiValidator]]. */
interface CompiledPath {
    template: string;
    pattern: RegExp;
    operations: Record<string, unknown>;
}
declare class OpenApiSpec {
    readonly paths: ReadonlyArray<CompiledPath>;
    /** Raw document, kept so validators can resolve `$ref`s. */
    readonly raw: Record<string, unknown>;
    constructor(paths: ReadonlyArray<CompiledPath>, 
    /** Raw document, kept so validators can resolve `$ref`s. */
    raw?: Record<string, unknown>);
    static parse(raw: string | null | undefined): OpenApiSpec | null;
    /** Resolve a local `#/...` JSON pointer. Returns null when unresolvable. */
    resolveRef(ref: string): Record<string, unknown> | null;
}

/** Pure validator: given a parsed [[OpenApiSpec]] and a request
 *  (method/path/headers/query/body), produce a [[SDKValidationResult]].
 *  No I/O. Never throws — validation is advisory and must fail open.
 *
 *  Violation taxonomy (identical across Argos SDKs):
 *    UNKNOWN_ROUTE 80 · MISSING_PARAM 60 · INVALID_BODY 50 · TYPE_MISMATCH 30
 */

declare const OpenApiValidator: {
    validate(spec: OpenApiSpec, method: string, path: string, headers: Record<string, string>, query: Record<string, string>, body?: unknown): SDKValidationResult;
};

/** Validates outbound metadata before it's sent to `/api/v1/ingest`. */
declare function validateRFC3339(value: string): boolean;
declare function validateIP(value: string): boolean;
declare function validateUUID(value: string): boolean;
declare function validateMetadata(metadata: Record<string, unknown>): void;

/** Inbound port: the facade host apps and framework middlewares call. */

interface IArgosClient {
    getConfig(): ArgosConfig;
    getEnvironmentId(): string;
    initialize(): Promise<void>;
    specValidator(): SpecValidationService;
    ingest(payload: Record<string, unknown>, metadata?: Record<string, string>): Promise<Event>;
    ingestBatch(payloads: Record<string, unknown>[], metadata?: Record<string, string>[]): Promise<Event[]>;
    queueEvent(payload: Record<string, unknown>, metadata?: Record<string, string>): void;
    flushQueue(): Promise<Event[]>;
    isBlocked(ip: string): Promise<{
        blocked: boolean;
        reason: string;
    }>;
    isUserBlocked(userId: string): Promise<{
        blocked: boolean;
        reason: string;
    }>;
    checkAccess(ip?: string, userId?: string): Promise<BlockStatus>;
    getBlocklist(): Promise<BlocklistEntry[]>;
    blockIP(ip: string, envId: string, reason?: string): Promise<BlocklistEntry>;
    blockUser(userId: string, envId: string, reason?: string): Promise<BlocklistEntry>;
    unblock(entryId: string): Promise<void>;
    getDecision(eventId: string): Promise<{
        verdict: string;
        reason: string;
    }>;
    healthCheck(): Promise<Record<string, unknown>>;
}

/** Default outbound transport — wraps `fetch`, applies SDK headers,
 *  runs the retry loop, and emits a `TransportResponse`. */

interface EnvProvider {
    get(): string;
}
declare class FetchArgosTransport implements ArgosTransport {
    private config;
    private breaker;
    private envId;
    private diag;
    private retry;
    constructor(config: ArgosConfig, breaker: CircuitBreaker, envId: EnvProvider, diag: Diagnostics);
    send(request: TransportRequest): Promise<TransportResponse>;
    private buildUrl;
    private buildHeaders;
}

/** Default [[SpecSource]] — fetches the OpenAPI document via the
 *  shared transport (so it picks up SDK headers + retry behaviour). */

declare class FetchSpecSource implements SpecSource {
    private transport;
    constructor(transport: ArgosTransport);
    fetch(): Promise<string | null>;
}

/**
 * Argos SDK - Express Middleware
 */

interface ExpressMiddlewareOptions {
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
declare function createExpressMiddleware(client: ArgosClient, options?: ExpressMiddlewareOptions): RequestHandler;

interface FastifyMiddlewareOptions {
    client: ArgosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
declare const createFastifyMiddleware: fastify.FastifyPluginCallback<FastifyMiddlewareOptions, fastify.RawServerDefault, fastify.FastifyTypeProviderDefault, fastify.FastifyBaseLogger>;

/**
 * Argos SDK - Koa Middleware
 */

interface KoaMiddlewareOptions {
    client: ArgosClient;
    mode?: 'sync' | 'async';
    includeHeaders?: boolean;
    includeBody?: boolean;
    excludePaths?: string[];
    identityHeader?: string;
    checkBlocklist?: boolean;
    environmentId?: string;
}
declare function createKoaMiddleware(options: KoaMiddlewareOptions): (ctx: Context, next: Next) => Promise<any>;

/** Add / remove / list blocklist entries. */

declare class BlockEntityUseCase {
    private transport;
    constructor(transport: ArgosTransport);
    blockIP(ip: string, envId: string, reason?: string): Promise<BlocklistEntry>;
    blockUser(userId: string, envId: string, reason?: string): Promise<BlocklistEntry>;
    unblock(entryId: string): Promise<void>;
    list(): Promise<BlocklistEntry[]>;
}

/**
 * Argos Security SDK — TypeScript / JavaScript.
 *
 * Hexagonal architecture:
 *   • domain/        — pure business logic, no I/O
 *   • ports/         — inbound + outbound interfaces
 *   • application/   — use cases composing the ports
 *   • adapters/http/ — concrete outbound port implementations (fetch)
 *   • composition/   — ArgosClient facade
 *   • middleware/    — framework driving adapters (express, fastify, …)
 */

declare class TransportError extends Error {
    statusCode?: number | undefined;
    response?: string | undefined;
    constructor(message: string, statusCode?: number | undefined, response?: string | undefined);
}

export { ArgosClient, ArgosConfig, ArgosTransport, BlockStatus, BlocklistCache, BlocklistEntry, BlockEntityUseCase as BlocklistManager, CircuitBreaker, type CircuitBreakerConfig, Clock, Diagnostics, Event, type ExpressMiddlewareOptions, type FastifyMiddlewareOptions, FetchArgosTransport, FetchSpecSource, FetchArgosTransport as HTTPTransport, type IArgosClient, type KoaMiddlewareOptions, OpenApiSpec, OpenApiValidator, RetryCalculator, type RetryConfig, RetryStrategy, SDKValidationResult, SDK_VERSION, SpecSource, SpecValidationService, TransportError, TransportRequest, TransportResponse, VERDICT_ALLOW, VERDICT_BLOCK, VERDICT_FLAG, VERDICT_PENDING, Verdict, createFastifyMiddleware as argusFastify, calculateDelay, createExpressMiddleware, createFastifyMiddleware, createKoaMiddleware, validateIP, validateMetadata, validateRFC3339, validateUUID, SDK_VERSION as version };
