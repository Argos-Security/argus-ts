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

// ─── Composition root + factories ───────────────────────────────────────
export {
  ArgosClient, createClient, createClientSync, argosClient,
  type ArgosClientPorts,
} from './composition/argos-client';

// ─── Domain ─────────────────────────────────────────────────────────────
export type {
  ArgosOptions, ArgosConfig, ProxyOptions, ProxyResponse, ProxySecurityResult,
} from './domain/configuration';

export { SDK_VERSION } from './version';

export {
  ArgosError, ArgosAPIError, ArgosAuthenticationError, ArgosRateLimitError,
  ArgosTimeoutError, ArgosCircuitOpenError, ArgosValidationError, ArgosQueueFullError,
  CircuitOpenError,
} from './domain/errors';

export {
  Event, normalizeEventResponse,
  type EventData, type DecisionData, type Session, type Investigation,
  type BlockStatus, type BlocklistEntry,
  Decision, isAllowed, isBlocked, isPending,
  Verdict, VERDICT_ALLOW, VERDICT_BLOCK, VERDICT_PENDING, VERDICT_FLAG,
} from './domain/models';

export {
  CircuitBreaker, type CircuitBreakerConfig,
  RetryStrategy, RetryCalculator, calculateDelay,
  type RetryConfig,
} from './domain/resilience';

export { BlocklistCache } from './domain/caching';

export {
  type SDKValidationResult, type SDKValidationViolation,
  OpenApiSpec, OpenApiValidator,
  validateMetadata, validateRFC3339, validateIP, validateUUID,
} from './domain/validation';

// ─── Ports (for tests + custom adapters) ────────────────────────────────
export {
  type ArgosTransport, type TransportRequest, type TransportResponse, isSuccess,
  type SpecSource,
  type Clock, SystemClock,
  type Diagnostics, ConsoleDiagnostics, NullDiagnostics,
} from './ports/outbound';

export type { IArgosClient } from './ports/inbound';

// ─── Application services ───────────────────────────────────────────────
export { SpecValidationService } from './application/services/spec-validation-service';

// ─── Adapters (advanced) ────────────────────────────────────────────────
export { FetchArgosTransport } from './adapters/http/fetch-transport';
export { FetchSpecSource     } from './adapters/http/fetch-spec-source';

// ─── Middlewares ────────────────────────────────────────────────────────
export {
  createExpressMiddleware, type ExpressMiddlewareOptions,
} from './middleware/express';
export {
  createFastifyMiddleware, type FastifyMiddlewareOptions,
  createFastifyMiddleware as argusFastify,
} from './middleware/fastify';
export {
  createKoaMiddleware, type KoaMiddlewareOptions,
} from './middleware/koa';

// ─── Legacy aliases (kept for backwards compat) ─────────────────────────
/** @deprecated use `FetchArgosTransport` instead. */
export { FetchArgosTransport as HTTPTransport } from './adapters/http/fetch-transport';

export class TransportError extends Error {
  constructor(message: string, public statusCode?: number, public response?: string) {
    super(message);
    this.name = 'TransportError';
  }
}

/** @deprecated functionality split into `CheckAccessUseCase` and `BlockEntityUseCase`. */
export { BlockEntityUseCase as BlocklistManager } from './application/use-cases/block-entity';

export { SDK_VERSION as version } from './version';
