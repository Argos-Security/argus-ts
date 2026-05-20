/** Computes the delay before retry attempt N. Pure — no I/O. */

export type RetryStrategyType = 'none' | 'linear' | 'exponential';

export enum RetryStrategy {
  NONE        = 'none',
  EXPONENTIAL = 'exponential',
  LINEAR      = 'linear',
}

export interface RetryConfig {
  strategy:   RetryStrategy | RetryStrategyType;
  baseDelay:  number;
  maxDelay:   number;
  jitter:     boolean;
  maxRetries: number;
}

export class RetryCalculator {
  constructor(public config: RetryConfig) {}

  calculateDelay(attempt: number): number {
    let delay: number;
    if (this.config.strategy === RetryStrategy.LINEAR) {
      delay = this.config.baseDelay * attempt;
    } else if (this.config.strategy === RetryStrategy.EXPONENTIAL) {
      delay = this.config.baseDelay * Math.pow(2, attempt - 1);
    } else {
      delay = this.config.baseDelay;
    }
    delay = Math.min(delay, this.config.maxDelay);
    if (this.config.jitter) delay = delay * (0.5 + Math.random() * 0.5);
    return delay;
  }
}

export function calculateDelay(
  attempt: number,
  strategy: RetryStrategy = RetryStrategy.EXPONENTIAL,
  baseDelay = 500,
  maxDelay = 30_000,
  jitter = true,
): number {
  return new RetryCalculator({ strategy, baseDelay, maxDelay, jitter, maxRetries: 3 })
    .calculateDelay(attempt);
}
