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

import {
  JidarConfig,
  JidarOptions,
  Event,
  Decision,
  Investigation,
  Session,
  JidarError,
  JidarAPIError,
  JidarAuthenticationError,
  JidarRateLimitError,
  JidarTimeoutError,
  JidarCircuitOpenError,
  JidarValidationError,
  BlockStatus,
  ProxyOptions,
  ProxyResponse,
} from './types';

const DEFAULT_BASE_URL = 'http://localhost:7656';
const DEFAULT_TIMEOUT = 30000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_BASE_DELAY = 500;
const DEFAULT_RETRY_MAX_DELAY = 30000;
const DEFAULT_CIRCUIT_BREAKER_THRESHOLD = 5;
const DEFAULT_CIRCUIT_BREAKER_TIMEOUT = 60000;
const DEFAULT_QUEUE_SIZE = 1000;

export interface RequestOptions {
  timeout?: number;
  signal?: AbortSignal;
}

export class JidarClient {
  private readonly config: Required<JidarConfig>;
  private failureCount = 0;
  private lastFailureTime = 0;
  private circuitOpen = false;
  private eventQueue: Array<{ payload: Record<string, unknown>; metadata?: Record<string, string> }> = [];
  private queueLock = false;

  constructor(options: JidarOptions) {
    this.config = {
      apiKey: options.apiKey,
      baseURL: options.baseURL ?? DEFAULT_BASE_URL,
      timeout: options.timeout ?? DEFAULT_TIMEOUT,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      retryStrategy: options.retryStrategy ?? 'exponential',
      retryBaseDelay: options.retryBaseDelay ?? DEFAULT_RETRY_BASE_DELAY,
      retryMaxDelay: options.retryMaxDelay ?? DEFAULT_RETRY_MAX_DELAY,
      retryJitter: options.retryJitter ?? true,
      circuitBreakerThreshold: options.circuitBreakerThreshold ?? DEFAULT_CIRCUIT_BREAKER_THRESHOLD,
      circuitBreakerTimeout: options.circuitBreakerTimeout ?? DEFAULT_CIRCUIT_BREAKER_TIMEOUT,
      queueSize: options.queueSize ?? DEFAULT_QUEUE_SIZE,
      trustedProxies: options.trustedProxies ?? [],
    };
  }

  public getConfig(): Required<JidarConfig> {
    return this.config;
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-API-Key': this.config.apiKey,
      'User-Agent': 'Jidar-TS-SDK/1.0.0',
    };
  }

  private isCircuitOpen(): boolean {
    if (!this.circuitOpen) return false;

    if (this.lastFailureTime) {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed > this.config.circuitBreakerTimeout) {
        console.log('[Jidar] Circuit breaker: attempting reset');
        this.circuitOpen = false;
        this.failureCount = 0;
        return false;
      }
    }

    return true;
  }

  private recordFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.config.circuitBreakerThreshold) {
      this.circuitOpen = true;
      console.warn(`[Jidar] Circuit breaker opened after ${this.failureCount} failures`);
    }
  }

  private recordSuccess(): void {
    this.failureCount = 0;
    this.circuitOpen = false;
  }

  private calculateDelay(attempt: number): number {
    let delay: number;

    if (this.config.retryStrategy === 'linear') {
      delay = this.config.retryBaseDelay * attempt;
    } else {
      delay = this.config.retryBaseDelay * Math.pow(2, attempt - 1);
    }

    delay = Math.min(delay, this.config.retryMaxDelay);

    if (this.config.retryJitter) {
      delay = delay * (0.5 + Math.random() * 0.5);
    }

    return delay;
  }

  private async request<T>(
    method: string,
    endpoint: string,
    body?: Record<string, unknown>,
    params?: Record<string, string>
  ): Promise<T> {
    if (this.isCircuitOpen()) {
      throw new JidarCircuitOpenError('Circuit breaker is open. Too many recent failures.');
    }

    let lastError: Error = new JidarError('Unknown error');
    const url = new URL(endpoint, this.config.baseURL);

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        url.searchParams.append(key, value);
      });
    }

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        const response = await fetch(url.toString(), {
          method,
          headers: this.getHeaders(),
          body: body ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(this.config.timeout),
        });

        this.recordSuccess();

        if (response.status === 200 || response.status === 201) {
          const data = await response.json();
          return data as T;
        }

        // Handle 403 with event data (ingest returns event even when blocked)
        if (response.status === 403 && endpoint === '/api/v1/ingest') {
          const data = await response.json();
          return data as T;
        }

        const errorText = await response.text();

        if (response.status === 401) {
          throw new JidarAuthenticationError('Invalid API key', response.status, errorText);
        }

        if (response.status === 429) {
          const retryAfter = parseFloat(response.headers.get('Retry-After') || '60');
          throw new JidarRateLimitError('Rate limit exceeded', response.status, errorText, retryAfter);
        }

        if (response.status >= 500) {
          throw new JidarAPIError(`Server error: ${response.status}`, response.status, errorText);
        }

        throw new JidarAPIError(`API error: ${response.status}`, response.status, errorText);

      } catch (error) {
        if (error instanceof JidarError) {
          throw error;
        }

        if (error instanceof Error) {
          if (error.name === 'TimeoutError' || error.message.includes('timeout')) {
            lastError = new JidarTimeoutError(`Request timeout: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.calculateDelay(attempt + 1);
              console.warn(`[Jidar] Request timeout, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.recordFailure();
            }
            continue;
          }

          if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
            lastError = new JidarError(`Connection error: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.calculateDelay(attempt + 1);
              console.warn(`[Jidar] Connection error, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.recordFailure();
            }
            continue;
          }
        }

        lastError = new JidarError(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
        this.recordFailure();
        throw lastError;
      }
    }

    throw lastError;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Ingest a single event to the Jidar API.
   */
  async ingest(
    payload: Record<string, unknown>,
    metadata?: Record<string, string>
  ): Promise<Event> {
    const data: Record<string, unknown> = { payload };
    if (metadata) {
      data.metadata = metadata;
    }

    const response = await this.request<Event>('POST', '/api/v1/ingest', data);
    // Normalize ID field (API returns event_id, we use ID)
    (response as Record<string, unknown>).ID = response.event_id || response.id || response.ID || 'unknown';
    return response;
  }

  /**
   * Ingest multiple events in a single batch request.
   */
  async ingestBatch(
    payloads: Record<string, unknown>[],
    metadata?: Record<string, string>[]
  ): Promise<Event[]> {
    const data: Record<string, unknown> = { payloads };
    if (metadata) {
      data.metadata = metadata;
    }

    const response = await this.request<Event[]>('POST', '/api/v1/ingest/batch', data);
    return response;
  }

  /**
   * Get the decision/verdict for an event.
   */
  async getDecision(eventId: string): Promise<Decision> {
    const response = await this.request<Decision>('GET', `/api/v1/events/${eventId}/decision`);
    return response;
  }

  /**
   * Queue an event for later processing.
   * Useful for high-throughput scenarios.
   */
  queueEvent(payload: Record<string, unknown>, metadata?: Record<string, string>): void {
    if (this.eventQueue.length >= this.config.queueSize) {
      console.warn('[Jidar] Event queue full, dropping oldest event');
      this.eventQueue.shift();
    }

    this.eventQueue.push({ payload, metadata });
  }

  /**
   * Flush all queued events to the API.
   */
  async flushQueue(): Promise<Event[]> {
    if (this.eventQueue.length === 0) {
      return [];
    }

    const events = [...this.eventQueue];
    this.eventQueue.length = 0;

    const payloads = events.map(e => e.payload);
    const metadata = events.map(e => e.metadata).filter((m): m is Record<string, string> => m !== undefined);

    if (metadata.length > 0) {
      return this.ingestBatch(payloads, metadata);
    } else {
      return this.ingestBatch(payloads);
    }
  }

  /**
   * Check the health of the Jidar API.
   */
  async healthCheck(): Promise<Record<string, unknown>> {
    const response = await this.request<Record<string, unknown>>('GET', '/health');
    return response;
  }

  /**
   * Check if an IP is blocked in Jidar.
   */
  async isBlocked(ip: string): Promise<{ blocked: boolean; reason: string }> {
    const response = await this.request<{ blocked: boolean; reason: string }>(
      'GET',
      '/api/v1/admin/blocklist/ip/check',
      undefined,
      { ip }
    );
    return response;
  }

  /**
   * Check if a user_id is blocked in Jidar.
   */
  async isUserBlocked(userId: string): Promise<{ blocked: boolean; reason: string }> {
    const response = await this.request<{ blocked: boolean; reason: string }>(
      'GET',
      '/api/v1/admin/blocklist/user/check',
      undefined,
      { user_id: userId }
    );
    return response;
  }

  /**
   * Check if an IP or user_id is blocked.
   */
  async checkAccess(ip?: string, userId?: string): Promise<BlockStatus> {
    const status: BlockStatus = {
      ip_blocked: false,
      ip_reason: '',
      user_blocked: false,
      user_reason: '',
      blocked: false,
      block_reason: '',
    };

    if (ip) {
      const result = await this.isBlocked(ip);
      if (result.blocked) {
        status.ip_blocked = true;
        status.ip_reason = result.reason || '';
        status.blocked = true;
        status.block_reason = result.reason || '';
      }
    }

    if (userId) {
      const result = await this.isUserBlocked(userId);
      if (result.blocked) {
        status.user_blocked = true;
        status.user_reason = result.reason || '';
        status.blocked = true;
        if (!status.block_reason) {
          status.block_reason = result.reason || '';
        } else {
          status.block_reason = `${status.block_reason}; ${result.reason || ''}`;
        }
      }
    }

    return status;
  }

  /**
   * Proxy a request to a third-party API through Jidar.
   * Applies security checks (IP/user blocklist) before forwarding.
   */
  async proxy(options: ProxyOptions): Promise<ProxyResponse> {
    const data = {
      url: options.url,
      method: options.method,
      headers: options.headers || {},
      body: options.body,
    };

    const response = await this.request<ProxyResponse>('POST', '/api/v1/proxy', data);
    return response;
  }

  /**
   * Close the client and release resources.
   */
  close(): void {
    this.eventQueue = [];
  }
}

/**
 * Create a JidarClient with sensible defaults.
 */
export function createClient(options: JidarOptions): JidarClient {
  return new JidarClient(options);
}
