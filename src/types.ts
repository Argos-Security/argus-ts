/**
 * Jidar Security SDK - Types
 */

export interface JidarOptions {
  /** Your Jidar API key */
  apiKey: string;
  /** Base URL of the Jidar API (default: http://localhost:7656) */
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
  /** Trusted proxies CIDR ranges for IP extraction */
  trustedProxies?: string[];
}

export interface JidarConfig extends Required<JidarOptions> { }

/** Event response from Jidar API */
export interface Event {
  ID: string;
  id?: string;
  event_id?: string;
  SessionID?: string;
  EnvironmentID?: string;
  Time?: string;
  Payload?: Record<string, unknown>;
  Session?: Session;
  Environment?: Record<string, unknown>;
  Decision?: Decision;
  Investigations?: Investigation[];
  // Signal from ingest response (for middleware use)
  verdict?: string;
  signal?: string;
  anomaly_score?: number;
}

/** Decision/verdict from Jidar API */
export interface Decision {
  verdict: 'Allow' | 'Block' | 'Pending' | 'allow' | 'block' | 'pending';
  reason?: string;
}

/** Investigation from Jidar API */
export interface Investigation {
  id: string;
  event_id: string;
  status: string;
  created_at: string;
  findings?: Record<string, unknown>;
}

/** Session from Jidar API */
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

/** Custom error classes */
export class JidarError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JidarError';
  }
}

export class JidarAPIError extends JidarError {
  statusCode: number;
  response: string;

  constructor(message: string, statusCode: number, response: string) {
    super(message);
    this.name = 'JidarAPIError';
    this.statusCode = statusCode;
    this.response = response;
  }
}

export class JidarAuthenticationError extends JidarAPIError {
  constructor(message: string, statusCode: number, response: string) {
    super(message, statusCode, response);
    this.name = 'JidarAuthenticationError';
  }
}

export class JidarRateLimitError extends JidarAPIError {
  retryAfter: number;

  constructor(message: string, statusCode: number, response: string, retryAfter: number) {
    super(message, statusCode, response);
    this.name = 'JidarRateLimitError';
    this.retryAfter = retryAfter;
  }
}

export class JidarTimeoutError extends JidarError {
  constructor(message: string) {
    super(message);
    this.name = 'JidarTimeoutError';
  }
}

export class JidarCircuitOpenError extends JidarError {
  constructor(message: string) {
    super(message);
    this.name = 'JidarCircuitOpenError';
  }
}

export class JidarValidationError extends JidarError {
  constructor(message: string) {
    super(message);
    this.name = 'JidarValidationError';
  }
}

/** Decision verdict helpers */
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
  jidar: ProxySecurityResult;
}
