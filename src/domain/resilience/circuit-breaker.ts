/** Pure state machine: counts consecutive failures, opens after `threshold`
 *  hits, auto-resets after `timeout`. */

import type { Clock } from '../../ports/outbound/clock';
import { SystemClock } from '../../ports/outbound/clock';

export interface CircuitBreakerConfig {
  threshold: number;
  timeout:   number;
}

export class CircuitBreaker {
  private failureCount   = 0;
  private lastFailureTime = 0;
  private circuitOpen    = false;

  constructor(
    public config: CircuitBreakerConfig = { threshold: 5, timeout: 60_000 },
    private clock: Clock = new SystemClock(),
  ) {}

  isOpen(): boolean {
    if (!this.circuitOpen) return false;
    if (this.lastFailureTime && this.clock.now() - this.lastFailureTime > this.config.timeout) {
      this.circuitOpen = false;
      this.failureCount = 0;
      return false;
    }
    return true;
  }

  recordSuccess(): void {
    this.failureCount = 0;
    this.circuitOpen  = false;
  }

  recordFailure(): void {
    this.failureCount++;
    this.lastFailureTime = this.clock.now();
    if (this.failureCount >= this.config.threshold) this.circuitOpen = true;
  }

  get failureCountValue(): number { return this.failureCount; }

  reset(): void {
    this.failureCount    = 0;
    this.circuitOpen     = false;
    this.lastFailureTime = 0;
  }
}
