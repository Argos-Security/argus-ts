/** Argos SDK error hierarchy. */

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
  constructor(message = 'Circuit breaker is open') {
    super(message);
    this.name = 'ArgosCircuitOpenError';
  }
}

export class ArgosValidationError extends ArgosError {
  statusCode?: number;
  response?: string;
  constructor(message: string, statusCode?: number, response?: string) {
    super(message);
    this.name = 'ArgosValidationError';
    this.statusCode = statusCode;
    this.response = response;
  }
}

export class ArgosQueueFullError extends ArgosError {
  constructor(message = 'Event queue is full') {
    super(message);
    this.name = 'ArgosQueueFullError';
  }
}

// Alias for the old circuit breaker file's exported name.
export { ArgosCircuitOpenError as CircuitOpenError };
