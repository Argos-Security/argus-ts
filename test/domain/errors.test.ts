import { describe, expect, it } from 'vitest';
import {
  ArgosAPIError, ArgosAuthenticationError, ArgosCircuitOpenError, ArgosError,
  ArgosQueueFullError, ArgosRateLimitError, ArgosTimeoutError, ArgosValidationError,
  CircuitOpenError,
} from '../../src/domain/errors';

describe('error hierarchy', () => {
  it('all typed errors extend ArgosError', () => {
    const errors = [
      new ArgosAPIError('x', 500, 'body'),
      new ArgosAuthenticationError('x', 401, ''),
      new ArgosRateLimitError('x', 429, '', 42),
      new ArgosTimeoutError('x'),
      new ArgosCircuitOpenError(),
      new ArgosValidationError('x', 400, '[]'),
      new ArgosQueueFullError(),
    ];
    for (const e of errors) expect(e).toBeInstanceOf(ArgosError);
  });

  it('preserves status, response body and retryAfter', () => {
    const api = new ArgosAPIError('boom', 502, 'bad gateway');
    expect(api.statusCode).toBe(502);
    expect(api.response).toBe('bad gateway');

    const rate = new ArgosRateLimitError('slow down', 429, '', 17);
    expect(rate.retryAfter).toBe(17);
    expect(rate.name).toBe('ArgosRateLimitError');
  });

  it('exposes CircuitOpenError as an alias of ArgosCircuitOpenError', () => {
    expect(CircuitOpenError).toBe(ArgosCircuitOpenError);
  });

  it('has stable, descriptive names', () => {
    expect(new ArgosError('x').name).toBe('ArgosError');
    expect(new ArgosAuthenticationError('x', 401, '').name).toBe('ArgosAuthenticationError');
    expect(new ArgosValidationError('x').name).toBe('ArgosValidationError');
  });
});
