/** Default outbound transport — wraps `fetch`, applies SDK headers,
 *  runs the retry loop, and emits a `TransportResponse`. */

import type { ArgosConfig } from '../../domain/configuration';
import { ArgosError, ArgosCircuitOpenError, ArgosTimeoutError } from '../../domain/errors';
import { CircuitBreaker, RetryCalculator } from '../../domain/resilience';
import type { ArgosTransport, TransportRequest, TransportResponse } from '../../ports/outbound/transport';
import type { Diagnostics } from '../../ports/outbound/diagnostics';

interface EnvProvider { get(): string }

export class FetchArgosTransport implements ArgosTransport {
  private retry: RetryCalculator;

  constructor(
    private config:  ArgosConfig,
    private breaker: CircuitBreaker,
    private envId:   EnvProvider,
    private diag:    Diagnostics,
  ) {
    this.retry = new RetryCalculator({
      strategy:   this.config.retryStrategy,
      baseDelay:  this.config.retryBaseDelay,
      maxDelay:   this.config.retryMaxDelay,
      jitter:     this.config.retryJitter,
      maxRetries: this.config.maxRetries,
    });
  }

  async send(request: TransportRequest): Promise<TransportResponse> {
    if (this.breaker.isOpen()) throw new ArgosCircuitOpenError();

    const url = this.buildUrl(request);
    const headers = this.buildHeaders(request.extraHeaders);

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        const response = await fetch(url, {
          method:  request.method,
          headers,
          body:    request.body ? JSON.stringify(request.body) : undefined,
          signal:  AbortSignal.timeout(this.config.timeout),
        });

        const status = response.status;
        const body   = await response.text();

        if (status >= 200 && status < 300) {
          this.breaker.recordSuccess();
          return { status, body };
        }
        // Server errors trigger retry + feed the breaker; client errors flow through.
        if (status >= 500 && attempt < this.config.maxRetries) {
          await sleep(this.retry.calculateDelay(attempt + 1));
          continue;
        }
        if (status >= 500) this.breaker.recordFailure();
        let retryAfterSecs: number | undefined;
        if (status === 429) {
          const ra = response.headers.get('Retry-After');
          retryAfterSecs = ra ? parseFloat(ra) : 60;
        }
        return { status, body, retryAfterSecs };
      } catch (e) {
        const err = e as Error;
        const isTimeout = err.name === 'TimeoutError' || err.message.includes('timeout');
        const isNetwork = err.message.includes('Failed to fetch') || err.message.includes('NetworkError');
        if (isTimeout) {
          lastError = new ArgosTimeoutError(`Request timeout: ${err.message}`);
        } else if (isNetwork) {
          lastError = new ArgosError(`Connection error: ${err.message}`);
        } else {
          this.breaker.recordFailure();
          throw new ArgosError(`Unexpected error: ${err.message}`);
        }

        if (attempt < this.config.maxRetries) {
          this.diag.warn(`Retrying after ${err.name || 'error'}…`);
          await sleep(this.retry.calculateDelay(attempt + 1));
        } else {
          this.breaker.recordFailure();
        }
      }
    }

    throw lastError ?? new ArgosError('Unknown transport error');
  }

  private buildUrl(req: TransportRequest): string {
    const url = new URL(req.endpoint, this.config.baseURL);
    if (req.query) {
      for (const [k, v] of Object.entries(req.query)) url.searchParams.append(k, v);
    }
    return url.toString();
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const h: Record<string, string> = {
      'Content-Type':            'application/json',
      'X-API-Key':               this.config.apiKey,
      'User-Agent':              'Argos-TypeScript-SDK/1.0.0',
      'X-Argos-Schema-Version':  '2',
    };
    const eid = this.envId.get();
    if (eid) h['X-Environment-ID'] = eid;
    return { ...h, ...(extra ?? {}) };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
