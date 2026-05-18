/**
 * Argos Security SDK - Core Client
 * 
 * Production-ready TypeScript client for Argos security API.
 * Features:
 * - Retry with exponential backoff and jitter
 * - Circuit breaker pattern
 * - Event queue for offline resilience
 * - Connection pooling
 */

import {
  ArgosConfig,
  ArgosOptions,
  Event,
  Decision,
  Investigation,
  Session,
  ArgosError,
  ArgosAPIError,
  ArgosAuthenticationError,
  ArgosRateLimitError,
  ArgosTimeoutError,
  ArgosCircuitOpenError,
  ArgosValidationError,
  BlockStatus,
  ProxyOptions,
  ProxyResponse,
  BlocklistEntry,
} from './types';
import { validateMetadata } from './validation/validator';
import { SpecValidator } from './spec/validator';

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
  private failureCount = 0;
  private lastFailureTime = 0;
  private circuitOpen = false;
  private eventQueue: Array<{ payload: Record<string, unknown>; metadata?: Record<string, string> }> = [];
  private queueLock = false;
  private flushTimer?: NodeJS.Timeout;
  private readonly DEFAULT_FLUSH_INTERVAL = 5000;
  public specValidator: SpecValidator;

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

    this.specValidator = new SpecValidator(this.config.baseURL, this.config.apiKey);
    this.specValidator.initialize().catch(() => {});

    // Auto-detect environment_id in the background. The backend now
    // requires the X-Environment-ID header on every ingest call, so this
    // must run on plain `new ArgosClient(...)` — matches the Go/Python/Ruby
    // SDKs which auto-init in a background thread.
    if (!this.config.environmentId) {
      this.detectEnvironmentId().catch(() => { /* swallow — fail open */ });
    }

    if (this.config.queueSize > 0) {
      this.startAutoFlush(options.flushInterval ?? this.DEFAULT_FLUSH_INTERVAL);
    }
  }

  /**
   * Initialize the client - must be called after construction if not providing environmentId.
   * This ensures environmentId is detected synchronously (like Python).
   * 
   * Example:
   *   const client = new ArgosClient({ apiKey: '...' });
   *   await client.initialize(); // Wait for environment detection
   */
  async initialize(): Promise<void> {
    if (!this.config.environmentId) {
      await this.detectEnvironmentId();
    }
  }

  /**
   * Create a fully initialized client (recommended).
   * This ensures environment detection completes before returning.
   * 
   * Example:
   *   const client = await ArgosClient.create({ apiKey: '...' });
   */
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

  public getEnvironmentId(): string {
    return this.config.environmentId;
  }

  /**
   * Get environment ID synchronously, triggering detection if not available.
   * Returns what we have (even if empty) - caller should handle empty case.
   */
  public getEnvironmentIdOrEmpty(): string {
    if (!this.config.environmentId) {
      this.detectEnvironmentId().catch(() => {});
    }
    return this.config.environmentId;
  }

  public getConfig(): Required<ArgosConfig> {
    return this.config;
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-API-Key': this.config.apiKey,
      'User-Agent': 'Argos-JS-SDK/1.0.0',
      'X-Argos-Schema-Version': '2',
    };
  }

  private isCircuitOpen(): boolean {
    if (!this.circuitOpen) return false;

    if (this.lastFailureTime) {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed > this.config.circuitBreakerTimeout) {
        console.log('[Argos] Circuit breaker: attempting reset');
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
      console.warn(`[Argos] Circuit breaker opened after ${this.failureCount} failures`);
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
              const delay = this.calculateDelay(attempt + 1);
              console.warn(`[Argos] Request timeout, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.recordFailure();
            }
            continue;
          }

          if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
            lastError = new ArgosError(`Connection error: ${error.message}`);
            if (attempt < this.config.maxRetries) {
              const delay = this.calculateDelay(attempt + 1);
              console.warn(`[Argos] Connection error, retrying in ${delay.toFixed(0)}ms`);
              await this.sleep(delay);
            } else {
              this.recordFailure();
            }
            continue;
          }
        }

        lastError = new ArgosError(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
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
   * Ingest a single event to the Argos API.
   */
  async ingest(
    payload: Record<string, unknown>,
    metadata?: Record<string, string>
  ): Promise<Event> {
    const packet = this._preparePacket(payload, metadata);
    await this.validateSpecLocally(packet);
    
    // Validate metadata before sending
    validateMetadata(packet.metadata);

    console.log('[Argos] Ingest packet:', JSON.stringify(packet));

    const response = await this.request<Event>('POST', '/api/v1/ingest', packet);
    // @ts-ignore - Normalize ID field (API returns event_id, we prefer ID)
    response.id = response.event_id || response.id || response.ID || 'unknown';
    
    // Attach payload to the response Event
    response.payload = payload;

    // Auto-block IP if verdict is BLOCK and auto-block is enabled
    console.log('[Argos] Ingest response:', JSON.stringify(response), 'autoBlockOnBlock:', this.config.autoBlockOnBlock);
    if (this.config.autoBlockOnBlock) {
      const verdict = (response.verdict || response.signal || '').toUpperCase();
      console.log('[Argos] Verdict:', verdict, 'client_ip:', metadata?.client_ip, 'env_id:', metadata?.env_id);
      // Check for non-empty values (empty string "" is truthy in JS/TS!)
      if (verdict === 'BLOCK' && metadata?.client_ip && metadata?.env_id && metadata.env_id.trim() !== '') {
        try {
          await this.blockIP(metadata.client_ip, metadata.env_id, 'auto_blocked: ML verdict');
          console.log(`[Argos] Auto-blocked IP ${metadata.client_ip} after BLOCK verdict`);
        } catch (err) {
          console.error(`[Argos] Auto-block failed for IP ${metadata.client_ip}:`, err);
        }
      }
    }

    return response;
  }

  /**
   * Ingest multiple events in a single batch request.
   */
  async ingestBatch(
    payloads: Record<string, unknown>[],
    metadata?: Record<string, string>[]
  ): Promise<Event[]> {
    const packets = payloads.map((p, i) => this._preparePacket(p, metadata ? metadata[i] : undefined));
    await Promise.all(packets.map(p => this.validateSpecLocally(p)));
    
    // Validate all metadata
    packets.forEach(p => validateMetadata(p.metadata));

    const data = {
      events: packets.map(p => ({
        payload: p.payload,
        metadata: p.metadata,
      })),
    };

    const response = await this.request<Event[]>('POST', '/api/v1/ingest/batch', data);
    
    // Attach payloads to response Events
    return response.map((event, i) => {
      event.payload = payloads[i];
      return event;
    });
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
      console.warn('[Argos] Event queue full, dropping oldest event');
      this.eventQueue.shift();
    }

    this.eventQueue.push({ payload, metadata });
  }

  /**
   * Start auto-flushing the event queue at the specified interval.
   */
  private startAutoFlush(interval: number): void {
    this.flushTimer = setInterval(async () => {
      try {
        await this.flushQueue();
      } catch (error) {
        console.error('[Argos] Auto-flush error:', error);
      }
    }, interval);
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
   * Check the health of the Argos API.
   */
  async healthCheck(): Promise<Record<string, unknown>> {
    const response = await this.request<Record<string, unknown>>('GET', '/health');
    return response;
  }

  /**
   * Check if an IP is blocked in Argos.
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
   * Check if a user_id is blocked in Argos.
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
   * Get all blocklist entries.
   */
  async getBlocklist(): Promise<BlocklistEntry[]> {
    const response = await this.request<BlocklistEntry[]>('GET', '/api/v1/admin/blocklist');
    return response;
  }

  /**
   * Block an IP address.
   */
  async blockIP(ip: string, environmentId: string, reason?: string): Promise<BlocklistEntry> {
    const data: Record<string, unknown> = {
      type: 'ip',
      value: ip,
      environment_id: environmentId,
    };
    if (reason) {
      data.reason = reason;
    }

    const response = await this.request<BlocklistEntry>('POST', '/api/v1/admin/blocklist', data);
    return response;
  }

  /**
   * Block a user.
   */
  async blockUser(userId: string, environmentId: string, reason?: string): Promise<BlocklistEntry> {
    const data: Record<string, unknown> = {
      type: 'user',
      value: userId,
      environment_id: environmentId,
    };
    if (reason) {
      data.reason = reason;
    }

    const response = await this.request<BlocklistEntry>('POST', '/api/v1/admin/blocklist', data);
    return response;
  }

  /**
   * Remove an entry from the blocklist.
   */
  async unblock(entryId: string): Promise<void> {
    await this.request<void>('DELETE', `/api/v1/admin/blocklist/${entryId}`);
  }

  /**
   * Proxy a request to a third-party API through Argos.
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

  private async validateSpecLocally(packet: { payload: Record<string, unknown>; metadata: Record<string, string> }): Promise<void> {
    if (!this.specValidator) {
      return;
    }

    try {
      const payload = packet.payload;
      const event = (payload.event || {}) as Record<string, any>;
      const method = event.method;
      const path = event.path;

      if (!method || !path) {
        return;
      }

      const data = (payload.data || {}) as Record<string, any>;
      const headers = (data.headers || {}) as Record<string, string>;
      const query = (data.query || {}) as Record<string, string>;
      const body = data.body;

      const res = await this.specValidator.validate(method, path, headers, query, body);
      if (res) {
        packet.metadata.sdk_validation = JSON.stringify(res);
        console.log(`[Argos-SDK] Event validated locally: valid=${res.valid} route_matched=${res.route_matched}`);
      }
    } catch (err) {
      console.warn(`[Argos-SDK] Event local validation skipped or failed:`, err);
    }
  }

  /**
   * Internal helper to ensure all ingestion calls have consistent structure.
   */
  private _preparePacket(payload: Record<string, unknown>, metadata?: Record<string, string>): { payload: Record<string, unknown>; metadata: Record<string, string> } {
    const m = { ...(metadata || {}) };

    // Normalize environment ID
    if (!m.env_id && this.config.environmentId) {
      m.env_id = this.config.environmentId;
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

  /**
   * Close the client and release resources.
   */
  // close(): void {
  //   this.eventQueue = [];
  // }
}

/**
 * Create an ArgosClient with sensible defaults.
 * This creates a fully initialized client (awaitable via .initialize()).
 */
export async function createClient(options: ArgosOptions): Promise<ArgosClient> {
  const client = new ArgosClient(options);
  await client.initialize();
  return client;
}

// Legacy alias - creates client but doesn't initialize (for backwards compatibility)
export function createClientSync(options: ArgosOptions): ArgosClient {
  return new ArgosClient(options);
}

// Legacy alias
export const argosClient = ArgosClient;
