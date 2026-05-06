/** Circuit breaker implementation for resilient operations. */

export interface CircuitBreakerConfig {
  threshold: number;
  timeout: number;
}

export class CircuitOpenError extends Error {
  constructor(message = 'Circuit breaker is open') {
    super(message);
    this.name = 'CircuitOpenError';
  }
}

export class CircuitBreaker {
  private failureCount = 0;
  private lastFailureTime = 0;
  private circuitOpen = false;

  constructor(public config: CircuitBreakerConfig = { threshold: 5, timeout: 60000 }) {}

  isOpen(): boolean {
    if (!this.circuitOpen) return false;

    if (this.lastFailureTime) {
      const elapsed = Date.now() - this.lastFailureTime;
      if (elapsed > this.config.timeout) {
        console.log('[Argos] Circuit breaker: attempting reset');
        this.circuitOpen = false;
        this.failureCount = 0;
        return false;
      }
    }

    return true;
  }

  recordSuccess(): void {
    this.failureCount = 0;
    this.circuitOpen = false;
  }

  recordFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.config.threshold) {
      this.circuitOpen = true;
      console.warn(`[Argos] Circuit breaker opened after ${this.failureCount} failures`);
    }
  }

  get failureCountValue(): number {
    return this.failureCount;
  }

  reset(): void {
    this.failureCount = 0;
    this.circuitOpen = false;
    this.lastFailureTime = 0;
  }
}