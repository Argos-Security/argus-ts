/**
 * Client-only sub-entry (`@argossecops/argos-sdk/client`). Re-exports the
 * composition-root client + the minimum domain types apps may need.
 *
 * Hexagonal layout lives in `./composition/argos-client.ts`.
 */

export {
  ArgosClient, createClient, createClientSync, argosClient,
  type ArgosClientPorts,
} from './composition/argos-client';

export type {
  ArgosOptions, ArgosConfig,
} from './domain/configuration';

export {
  ArgosError, ArgosAPIError, ArgosAuthenticationError, ArgosRateLimitError,
  ArgosTimeoutError, ArgosCircuitOpenError, ArgosValidationError,
} from './domain/errors';

export {
  Event, normalizeEventResponse,
  type BlockStatus, type BlocklistEntry,
} from './domain/models';
