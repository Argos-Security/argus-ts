/**
 * Types sub-entry (`@argossecops/argos-sdk/types`). Re-exports the public types
 * surface for consumers that want type-only imports.
 */

export type {
  ArgosOptions, ArgosConfig,
  ProxyOptions, ProxyResponse, ProxySecurityResult,
} from './domain/configuration';

export type {
  EventData, Session, Investigation,
  BlockStatus, BlocklistEntry,
  DecisionData,
} from './domain/models';

export type {
  SDKValidationResult, SDKValidationViolation,
} from './domain/validation';

// ─── Class re-exports (for users who want runtime + type) ───────────────
export {
  Event, Decision, isAllowed, isBlocked, isPending,
} from './domain/models';

export {
  ArgosError, ArgosAPIError, ArgosAuthenticationError, ArgosRateLimitError,
  ArgosTimeoutError, ArgosCircuitOpenError, ArgosValidationError,
} from './domain/errors';
