/** Argos Security SDK - Core Client */

import {
  CircuitBreaker,
  CircuitBreakerConfig,
  CircuitOpenError,
  RetryStrategy,
  RetryCalculator,
} from './core';
import {
  ArgosError,
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosCircuitOpenError,
  ArgosValidationError,
} from './utils/errors';
import { Event, BlockStatus, BlocklistEntry, normalizeEventResponse } from './models';
import type { ArgosOptions, ArgosConfig, ProxyOptions, ProxyResponse } from './types';
import { validateMetadata } from '../validation/validator';

const DEFAULT_BASE_URL = 'https://api.argossecops.com';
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

export class ArgosClient {
  private readonly config: Required<ArgosConfig>;
  private readonly circuitBreaker: CircuitBreaker;
  private readonly retryCalculator: RetryCalculator;
  private eventQueue: Array<{ payload: Record<string, unknown>; metadata?: Record<string, string> }> = [];
  private flushTimer?: NodeJS.Timeout;
  private readonly DEFAULT_FLUSH_INTERVAL = 5000;

  constructor(options: ArgosOptions) {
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
      flushInterval: options.flushInterval ?? this.DEFAULT_FLUSH_INTERVAL,
      autoBlockOnBlock: options.autoBlockOnBlock ?? false,
      autoBlockTTL: options.autoBlockTTL ?? 3600000,
      trustedProxies: options.trustedProxies ?? [],
      environmentId: options.environmentId ?? '',
    };

    this.circuitBreaker = new CircuitBreaker({
      threshold: this.config.circuitBreakerThreshold,
      timeout: this.config.circuitBreakerTimeout,
    });

    this.retryCalculator = new RetryCalculator({
      strategy: this.config.retryStrategy === 'linear' ? RetryStrategy.LINEAR : RetryStrategy.EXPONENTIAL,
      baseDelay: this.config.retryBaseDelay,
      maxDelay: this.config.retryMaxDelay,
      jitter: this.config.retryJitter,
      maxRetries: this.config.maxRetries,
    });

    if (this.config.queueSize > 0) {
      this.startAutoFlush(options.flushInterval ?? this.DEFAULT_FLUSH_INTERVAL);
    }

    // Auto-detect environment_id in the background. Backend requires
    // X-Environment-ID header on every ingest call; this matches the
    // Go/Python/Ruby SDKs which auto-init in a background thread.
    if (!this.config.environmentId) {
      this.detectEnvironmentId().catch(() => { /* swallow */ });
    }
  }

  async initialize(): Promise<void> {
    if (!this.config.environmentId) {
      await this.detectEnvironmentId();
    }
  }

  static async create(options: ArgosOptions): Promise<ArgosClient> {
    const client = new ArgosClient(options);
    await client.initialize();
    return client;
  }

  private async detectEnvironmentId(): Promise<void> {
    try {
      const url = new URL('/api/v1/me', this.config.baseURL);
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: this.getHeaders(),
        signal: AbortSignal.timeout(this.config.timeout),
      });

      if (response.status === 200) {
        const data = await response.json() as { environment_id?: string; organization_id?: string };
        if (data.environment_id) {
          this.config.environmentId = data.environment_id;
          console.info('[Argos] Auto-detected environmentId:', this.config.environmentId);
        }
      }
    } catch (error) {
      console.warn('[Argos] Could not auto-detect environmentId:', error);
    }
  }

  getEnvironmentId(): string {
    return this.config.environmentId;
  }

  getEnvironmentIdOrEmpty(): string {
    if (!this.config.environmentId) {
      this.detectEnvironmentId().catch(() => {});
    }
    return this.config.environmentId;
  }

  getConfig(): Required<ArgosConfig> {
    return this.config;
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-API-Key': this.config.apiKey,
      'User-Agent': 'Argos-TypeScript-SDK/1.0.0',
      'X-Argos-Schema-Version': '2',
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private async request<T>(
    method: string,
    endpoint: string,
    body?: Record<string, unknown>,
    params?: Record<string, string>
  ): Promise<T> {
    if (this.circuitBreaker.isOpen()) {
      throw new ArgosCircuitOpenError('Circuit breaker is open. Too many recent failures.');
    }

    let lastError: Error = new ArgosError('Unknown error');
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

        this.circuitBreaker.recordSuccess();

        if (response.status === 200 || response.status === 201) {
          const data = await response.json();
          return data as T;
        }

        if (response.status === 403) {
          const data = await response.json().catch(() => ({}));
          if (data && (data.event_id || data.id)) {
            return data as T;
          }
        }

        const errorText = await response.text();

        if (response.status === 401) {
          throw new ArgosAuthenticationError('Invalid API key', response.status, errorText);
        }

        if (response.status === 429) {
          const retryAfter = parseFloat(response.headers.get('Retry-After') || '60');
          throw new ArgosRateLimitError('Rate limit exceeded', response.status, errorText, retryAfter);
        }

        if (response.status >= 500) {
          throw new ArgosAPIError(`Server error: ${response.status}`, response.status, errorText);
        }

        throw new ArgosAPIError(`API error: ${response.status}`, response.status, errorText);

      } catch (error) {
        if (error instanceof ArgosError) {
          throw error;
        }

        if (error instanceof Error) {
          if (error.name === 'TimeoutError' || error.message.includes('timeout')) {
            lastError = new ArgosTimeoutError(`Request timeout: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.retryCalculator.calculateDelay(attempt + 1);
              console.warn(`[Argos] Request timeout, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.circuitBreaker.recordFailure();
            }
            continue;
          }

          if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
            lastError = new ArgosError(`Connection error: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.retryCalculator.calculateDelay(attempt + 1);
              console.warn(`[Argos] Connection error, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.circuitBreaker.recordFailure();
            }
            continue;
          }
        }

        lastError = new ArgosError(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
        this.circuitBreaker.recordFailure();
        throw lastError;
      }
    }

    throw lastError;
  }

  async ingest(
    payload: Record<string, unknown>,
    metadata?: Record<string, string>
  ): Promise<Event> {
    const packet = this._preparePacket(payload, metadata);
    
    // Validate metadata before sending
    validateMetadata(packet.metadata);

    const response = await this.request<Record<string, unknown>>('POST', '/api/v1/ingest', packet);
    const event = normalizeEventResponse(response);

    if (this.config.autoBlockOnBlock) {
      const verdict = (event.signal || '').toUpperCase();
      if (verdict === 'BLOCK' && packet.metadata.client_ip && packet.metadata.env_id) {
        try {
          await this.blockIP(packet.metadata.client_ip, packet.metadata.env_id, 'auto_blocked: ML verdict');
          console.log(`[Argos] Auto-blocked IP ${packet.metadata.client_ip} after BLOCK verdict`);
        } catch (err) {
          console.error(`[Argos] Auto-block failed for IP ${packet.metadata.client_ip}:`, err);
        }
      }
    }

    return event;
  }

  async ingestBatch(
    payloads: Record<string, unknown>[],
    metadata?: Record<string, string>[]
  ): Promise<Event[]> {
    const packets = payloads.map((p, i) => this._preparePacket(p, metadata ? metadata[i] : undefined));
    
    // Validate all metadata
    packets.forEach(p => validateMetadata(p.metadata));

    const data = { 
      events: packets.map(p => ({
        payload: p.payload,
        metadata: p.metadata
      }))
    };

    const response = await this.request<Record<string, unknown>[]>('POST', '/api/v1/ingest/batch', data);
    return response.map((r, i) => {
      const event = normalizeEventResponse(r);
      // Auto-block for batch items
      if (this.config.autoBlockOnBlock && (event.signal || '').toUpperCase() === 'BLOCK') {
        const m = packets[i].metadata;
        if (m.client_ip && m.env_id) {
            this.blockIP(m.client_ip, m.env_id, 'auto_blocked: ML batch verdict').catch(() => {});
        }
      }
      return event;
    });
  }

  async getDecision(eventId: string): Promise<{ verdict: string; reason: string }> {
    return this.request<{ verdict: string; reason: string }>('GET', `/api/v1/events/${eventId}/decision`);
  }

  queueEvent(payload: Record<string, unknown>, metadata?: Record<string, string>): void {
    if (this.eventQueue.length >= this.config.queueSize) {
      console.warn('[Argos] Event queue full, dropping oldest event');
      this.eventQueue.shift();
    }

    this.eventQueue.push({ payload, metadata });
  }

  private startAutoFlush(interval: number): void {
    this.flushTimer = setInterval(async () => {
      try {
        await this.flushQueue();
      } catch (error) {
        console.error('[Argos] Auto-flush error:', error);
      }
    }, interval);
  }

  async flushQueue(): Promise<Event[]> {
    if (this.eventQueue.length === 0) {
      return [];
    }

    const events = [...this.eventQueue];
    this.eventQueue.length = 0;

    const payloads = events.map(e => e.payload);
    const metadata = events.map(e => e.metadata || {});

    return this.ingestBatch(payloads, metadata);
  }

  async healthCheck(): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>('GET', '/health');
  }

  async isBlocked(ip: string): Promise<{ blocked: boolean; reason: string }> {
    return this.request<{ blocked: boolean; reason: string }>(
      'GET',
      '/api/v1/admin/blocklist/ip/check',
      undefined,
      { ip }
    );
  }

  async isUserBlocked(userId: string): Promise<{ blocked: boolean; reason: string }> {
    return this.request<{ blocked: boolean; reason: string }>(
      'GET',
      '/api/v1/admin/blocklist/user/check',
      undefined,
      { user_id: userId }
    );
  }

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

  async getBlocklist(): Promise<BlocklistEntry[]> {
    return this.request<BlocklistEntry[]>('GET', '/api/v1/admin/blocklist');
  }

  async blockIP(ip: string, environmentId: string, reason?: string): Promise<BlocklistEntry> {
    const data: Record<string, unknown> = {
      type: 'ip',
      value: ip,
      environment_id: environmentId,
    };
    if (reason) {
      data.reason = reason;
    }

    return this.request<BlocklistEntry>('POST', '/api/v1/admin/blocklist', data);
  }

  async blockUser(userId: string, environmentId: string, reason?: string): Promise<BlocklistEntry> {
    const data: Record<string, unknown> = {
      type: 'user',
      value: userId,
      environment_id: environmentId,
    };
    if (reason) {
      data.reason = reason;
    }

    return this.request<BlocklistEntry>('POST', '/api/v1/admin/blocklist', data);
  }

  async unblock(entryId: string): Promise<void> {
    await this.request<void>('DELETE', `/api/v1/admin/blocklist/${entryId}`);
  }

  async proxy(options: ProxyOptions): Promise<ProxyResponse> {
    const data = {
      url: options.url,
      method: options.method,
      headers: options.headers || {},
      body: options.body,
    };

    return this.request<ProxyResponse>('POST', '/api/v1/proxy', data);
  }

  /**
   * Internal helper to ensure all ingestion calls have consistent structure.
   */
  private _preparePacket(payload: Record<string, unknown>, metadata?: Record<string, string>): { payload: Record<string, unknown>; metadata: Record<string, string> } {
    const m = { ...(metadata || {}) };

    // Normalize environment ID. Callers (middlewares) often pass env_id as an
    // empty string when auto-detection hasn't completed yet — strip those so
    // the backend can fall back to resolving the env from the API key.
    if (!m.env_id || m.env_id === '') {
      delete m.env_id;
      if (this.config.environmentId) {
        m.env_id = this.config.environmentId;
      }
    }

    if (!m.schema_version) {
      m.schema_version = '2';
    }

    // Normalize client IP
    if (!m.client_ip) {
      if (m.ipAddress) {
        m.client_ip = m.ipAddress;
      } else if (payload.actor && (payload.actor as any).ip) {
        m.client_ip = (payload.actor as any).ip;
      } else if (payload.ip_address) {
        m.client_ip = payload.ip_address as string;
      }
    }

    // Normalize external ID
    if (!m.externalID && !m.external_id) {
      const userId = (payload.user_id as string) || (payload.actor ? (payload.actor as any).user_id : undefined);
      m.externalID = userId || 'anonymous';
    }

    // Normalize User Agent
    if (!m.userAgent) {
      if (m.user_agent) {
        m.userAgent = m.user_agent;
      } else if (payload.actor && (payload.actor as any).ua) {
        m.userAgent = (payload.actor as any).ua;
      }
    }

    return {
      payload,
      metadata: m,
    };
  }
}

export async function createClient(options: ArgosOptions): Promise<ArgosClient> {
  const client = new ArgosClient(options);
  await client.initialize();
  return client;
}

export function createClientSync(options: ArgosOptions): ArgosClient {
  return new ArgosClient(options);
}

export const argosClient = ArgosClient;