/** Argos Security SDK - Configuration Types */

export interface ArgosOptions {
  /** Your Argos API key */
  apiKey: string;
  /** Base URL of the Argos API (default: https://argos-api.tachyonix.net) */
  baseURL?: string;
  /** Request timeout in ms (default: 30000) */
  timeout?: number;
  /** Maximum retry attempts (default: 3) */
  maxRetries?: number;
  /** Retry strategy (default: exponential) */
  retryStrategy?: 'none' | 'linear' | 'exponential';
  /** Base delay for exponential backoff in ms (default: 500) */
  retryBaseDelay?: number;
  /** Maximum delay cap in ms (default: 30000) */
  retryMaxDelay?: number;
  /** Add jitter to prevent thundering herd (default: true) */
  retryJitter?: boolean;
  /** Failures before circuit opens (default: 5) */
  circuitBreakerThreshold?: number;
  /** Seconds before circuit attempts reset (default: 60) */
  circuitBreakerTimeout?: number;
  /** Event queue size (default: 1000) */
  queueSize?: number;
  /** Auto-flush interval in ms (default: 5000). Set to 0 to disable. */
  flushInterval?: number;
  /** Automatically block IP when ingest returns BLOCK verdict (default: false) */
  autoBlockOnBlock?: boolean;
  /** TTL in ms for auto-blocked IPs (default: 3600000 = 1 hour) */
  autoBlockTTL?: number;
  /** Trusted proxies CIDR ranges for IP extraction */
  trustedProxies?: string[];
  /** Environment ID for auto-block functionality */
  environmentId?: string;
}

export interface ArgosConfig extends Required<ArgosOptions> {}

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