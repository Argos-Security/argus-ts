/** Translates raw [[TransportResponse]] into typed results or maps to
 *  the right [[ArgosError]] subtype. Centralizes wire-format quirks. */

import {
  ArgosError, ArgosAPIError, ArgosAuthenticationError, ArgosRateLimitError,
} from '../../domain/errors';
import { isSuccess, type TransportResponse } from '../../ports/outbound/transport';

export const ResponseInterpreter = {
  /** Parse a successful or 403-ingest response into JSON. Throws ArgosError on
   *  other failures. A 403 on /ingest is the ML BLOCK verdict — surface its
   *  body to the caller so the caller can normalise it into an Event. */
  interpretIngest(res: TransportResponse): Record<string, unknown> {
    if (isSuccess(res) || res.status === 403) {
      return parseJson(res.body);
    }
    throw mapError(res);
  },

  /** Parse a successful response. Throws on any non-2xx. */
  interpret(res: TransportResponse): Record<string, unknown> {
    if (isSuccess(res)) return parseJson(res.body);
    throw mapError(res);
  },
};

function parseJson(body: string): Record<string, unknown> {
  if (!body) return {};
  try {
    const v = JSON.parse(body);
    return (typeof v === 'object' && v !== null) ? v as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function mapError(res: TransportResponse): ArgosError {
  if (res.status === 401) return new ArgosAuthenticationError('Invalid API key', 401, res.body);
  if (res.status === 429) return new ArgosRateLimitError('Rate limit exceeded', 429, res.body, res.retryAfterSecs ?? 60);
  if (res.status >= 500)  return new ArgosAPIError(`Server error: ${res.status}`, res.status, res.body);
  return new ArgosAPIError(`API error: ${res.status}`, res.status, res.body);
}
