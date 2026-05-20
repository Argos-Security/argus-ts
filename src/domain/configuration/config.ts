/**
 * SDK configuration. Pure data — no I/O, no side effects.
 */

export interface ArgosOptions {
  /** Your Argos API key (required) */
  apiKey: string;
  /** Base URL of the Argos API (default: https://api.argossecops.com) */
  baseURL?: string;
  /** Request timeout in ms (default: 30000) */
  timeout?: number;
  /** Maximum retry attempts (default: 3) */
  maxRetries?: number;
  /** Retry strategy (default: 'exponential') */
  retryStrategy?: 'none' | 'linear' | 'exponential';
  /** Base delay for backoff in ms (default: 500) */
  retryBaseDelay?: number;
  /** Maximum delay cap in ms (default: 30000) */
  retryMaxDelay?: number;
  /** Add jitter to prevent thundering herd (default: true) */
  retryJitter?: boolean;
  /** Failures before circuit opens (default: 5) */
  circuitBreakerThreshold?: number;
  /** Ms before circuit attempts reset (default: 60000) */
  circuitBreakerTimeout?: number;
  /** Event queue size (default: 1000) */
  queueSize?: number;
  /** Auto-flush interval in ms (default: 5000, 0 disables) */
  flushInterval?: number;
  /** Automatically block IP when ingest returns BLOCK verdict (default: false) */
  autoBlockOnBlock?: boolean;
  /** TTL in ms for auto-blocked IPs (default: 3600000) */
  autoBlockTTL?: number;
  /** Trusted proxies CIDR ranges */
  trustedProxies?: string[];
  /** Environment ID — auto-detected via /api/v1/me if absent */
  environmentId?: string;
  /** OpenAPI spec cache TTL ms (default: 3600000) */
  specCacheTtl?: number;
  /** Blocklist cache TTL ms (default: 60000) */
  blocklistCacheTtl?: number;
}

export type ArgosConfig = Required<ArgosOptions>;

export const DEFAULTS: ArgosConfig = {
  apiKey: '',
  baseURL: 'https://api.argossecops.com',
  timeout: 30_000,
  maxRetries: 3,
  retryStrategy: 'exponential',
  retryBaseDelay: 500,
  retryMaxDelay: 30_000,
  retryJitter: true,
  circuitBreakerThreshold: 5,
  circuitBreakerTimeout: 60_000,
  queueSize: 1_000,
  flushInterval: 5_000,
  autoBlockOnBlock: false,
  autoBlockTTL: 3_600_000,
  trustedProxies: [],
  environmentId: '',
  specCacheTtl: 3_600_000,
  blocklistCacheTtl: 60_000,
};

export function mergeDefaults(opts: ArgosOptions): ArgosConfig {
  return { ...DEFAULTS, ...opts };
}

// ─── Proxy types (kept for backwards compat) ────────────────────────────

export interface ProxyOptions {
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers?: Record<string, string>;
  body?: unknown;
}

export interface ProxySecurityResult {
  verdict: 'allow' | 'block';
  reason?: string;
  client_ip: string;
  blocked: boolean;
}

export interface ProxyResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
  argos: ProxySecurityResult;
}
