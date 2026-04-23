/**
 * Argos Security SDK - Types
 */

export interface ArgosOptions {
  /** Your Argos API key */
  apiKey: string;
  /** Base URL of the Argos API (default: https://argos-api.tachynoix.net) */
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

export interface ArgosConfig extends Required<ArgosOptions> { }

/** Event response from Argos API */
export interface Event {
  id?: string;
  event_id?: string;
  session_id?: string;
  environment_id?: string;
  time?: string;
  payload?: Record<string, unknown>;
  session?: Session;
  environment?: Record<string, unknown>;
  decision?: Decision;
  investigations?: Investigation[];
  verdict?: string;
  signal?: string;
  anomaly_score?: number;
}

/** Decision/verdict from Argos API */
export interface Decision {
  verdict: 'Allow' | 'Block' | 'Pending' | 'allow' | 'block' | 'pending';
  reason?: string;
}

/** Investigation from Argos API */
export interface Investigation {
  id: string;
  event_id: string;
  status: string;
  created_at: string;
  findings?: Record<string, unknown>;
}

/** Session from Argos API */
export interface Session {
  id: string;
  identity_id: string;
  environment_id: string;
  started_at: string;
  ended_at?: string;
  user_agent?: string;
  ip_address?: string;
}

/** Result of an access check */
export interface BlockStatus {
  ip_blocked: boolean;
  ip_reason: string;
  user_blocked: boolean;
  user_reason: string;
  blocked: boolean;
  block_reason: string;
}

export class ArgosError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArgosError';
  }
}

export class ArgosAPIError extends ArgosError {
  statusCode: number;
  response: string;
  constructor(message: string, statusCode: number, response: string) {
    super(message);
    this.name = 'ArgosAPIError';
    this.statusCode = statusCode;
    this.response = response;
  }
}

export class ArgosAuthenticationError extends ArgosAPIError {
  constructor(message: string, statusCode: number, response: string) {
    super(message, statusCode, response);
    this.name = 'ArgosAuthenticationError';
  }
}

export class ArgosRateLimitError extends ArgosAPIError {
  retryAfter: number;
  constructor(message: string, statusCode: number, response: string, retryAfter: number) {
    super(message, statusCode, response);
    this.name = 'ArgosRateLimitError';
    this.retryAfter = retryAfter;
  }
}

export class ArgosTimeoutError extends ArgosError {
  constructor(message: string) {
    super(message);
    this.name = 'ArgosTimeoutError';
  }
}

export class ArgosCircuitOpenError extends ArgosError {
  constructor(message: string) {
    super(message);
    this.name = 'ArgosCircuitOpenError';
  }
}

export class ArgosValidationError extends ArgosError {
  constructor(message: string) {
    super(message);
    this.name = 'ArgosValidationError';
  }
}

export function isAllowed(decision: Decision): boolean {
  return decision.verdict.toLowerCase() === 'allow';
}

export function isBlocked(decision: Decision): boolean {
  return decision.verdict.toLowerCase() === 'block';
}

export function isPending(decision: Decision): boolean {
  return decision.verdict.toLowerCase() === 'pending';
}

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

/** Blocklist entry from API */
export interface BlocklistEntry {
  id: string;
  type: 'ip' | 'user';
  value: string;
  reason: string;
  blocked_at: string;
  expires_at: string | null;
  environment_id: string;
}
