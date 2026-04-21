/**
 * argos Security SDK - Types
 */

export interface argosOptions {
  /** Your argos API key */
  apiKey: string;
  /** Base URL of the argos API (default: http://localhost:7656) */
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
  /** Automatically block IP when ingest returns BLOCK verdict (default: false) */
  autoBlockOnBlock?: boolean;
  /** TTL in ms for auto-blocked IPs (default: 3600000 = 1 hour) */
  autoBlockTTL?: number;
  /** Trusted proxies CIDR ranges for IP extraction */
  trustedProxies?: string[];
}

export interface argosConfig extends Required<argosOptions> { }

/** Event response from argos API */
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

/** Decision/verdict from argos API */
export interface Decision {
  verdict: 'Allow' | 'Block' | 'Pending' | 'allow' | 'block' | 'pending';
  reason?: string;
}

/** Investigation from argos API */
export interface Investigation {
  id: string;
  event_id: string;
  status: string;
  created_at: string;
  findings?: Record<string, unknown>;
}

/** Session from argos API */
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

export class argosError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'argosError';
  }
}

export class argosAPIError extends argosError {
  statusCode: number;
  response: string;
  constructor(message: string, statusCode: number, response: string) {
    super(message);
    this.name = 'argosAPIError';
    this.statusCode = statusCode;
    this.response = response;
  }
}

export class argosAuthenticationError extends argosAPIError {
  constructor(message: string, statusCode: number, response: string) {
    super(message, statusCode, response);
    this.name = 'argosAuthenticationError';
  }
}

export class argosRateLimitError extends argosAPIError {
  retryAfter: number;
  constructor(message: string, statusCode: number, response: string, retryAfter: number) {
    super(message, statusCode, response);
    this.name = 'argosRateLimitError';
    this.retryAfter = retryAfter;
  }
}

export class argosTimeoutError extends argosError {
  constructor(message: string) {
    super(message);
    this.name = 'argosTimeoutError';
  }
}

export class argosCircuitOpenError extends argosError {
  constructor(message: string) {
    super(message);
    this.name = 'argosCircuitOpenError';
  }
}

export class argosValidationError extends argosError {
  constructor(message: string) {
    super(message);
    this.name = 'argosValidationError';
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
  argus: ProxySecurityResult;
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
