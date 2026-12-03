import { describe, expect, it } from 'vitest';
import { ResponseInterpreter } from '../../src/application/services/response-interpreter';
import {
  ArgosAPIError, ArgosAuthenticationError, ArgosRateLimitError,
} from '../../src/domain/errors';

describe('ResponseInterpreter', () => {
  it('parses a successful JSON body', () => {
    expect(ResponseInterpreter.interpret({ status: 200, body: '{"ok":true}' })).toEqual({ ok: true });
  });

  it('returns {} for empty, invalid or null bodies and passes arrays through', () => {
    expect(ResponseInterpreter.interpret({ status: 200, body: '' })).toEqual({});
    expect(ResponseInterpreter.interpret({ status: 200, body: 'null' })).toEqual({});
    expect(ResponseInterpreter.interpret({ status: 200, body: 'not json' })).toEqual({});
    // Blocklist listing endpoints legitimately return a top-level array.
    expect(ResponseInterpreter.interpret({ status: 200, body: '[1,2]' })).toEqual([1, 2]);
  });

  it('interprets a 403 ingest response as data (ML BLOCK verdict)', () => {
    expect(ResponseInterpreter.interpretIngest({
      status: 403, body: '{"verdict":"BLOCK","anomaly_score":0.97}',
    })).toEqual({ verdict: 'BLOCK', anomaly_score: 0.97 });
  });

  it('maps 401 to ArgosAuthenticationError', () => {
    expect(() => ResponseInterpreter.interpret({ status: 401, body: '' }))
      .toThrow(ArgosAuthenticationError);
  });

  it('maps 429 to ArgosRateLimitError and uses Retry-After fallback 60', () => {
    try {
      ResponseInterpreter.interpret({ status: 429, body: '' });
    } catch (e) {
      const err = e as ArgosRateLimitError;
      expect(err).toBeInstanceOf(ArgosRateLimitError);
      expect(err.retryAfter).toBe(60);
    }
    try {
      ResponseInterpreter.interpret({ status: 429, body: '', retryAfterSecs: 12 });
    } catch (e) {
      expect((e as ArgosRateLimitError).retryAfter).toBe(12);
    }
  });

  it('maps 5xx to ArgosAPIError with the status', () => {
    try {
      ResponseInterpreter.interpret({ status: 503, body: 'down' });
    } catch (e) {
      expect(e).toBeInstanceOf(ArgosAPIError);
      expect((e as ArgosAPIError).statusCode).toBe(503);
      expect((e as ArgosAPIError).response).toBe('down');
    }
  });

  it('maps other 4xx to ArgosAPIError', () => {
    try {
      ResponseInterpreter.interpret({ status: 404, body: '' });
    } catch (e) {
      expect((e as ArgosAPIError).statusCode).toBe(404);
    }
  });
});
