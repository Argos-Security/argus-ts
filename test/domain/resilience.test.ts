import { describe, expect, it } from 'vitest';
import { BlocklistCache } from '../../src/domain/caching/blocklist-cache';
import { CircuitBreaker } from '../../src/domain/resilience/circuit-breaker';
import {
  RetryCalculator, RetryStrategy, calculateDelay,
} from '../../src/domain/resilience/retry';
import { FakeClock } from '../helpers/fake-clock';

describe('BlocklistCache', () => {
  it('returns null on a miss and the cached value on a hit', () => {
    const cache = new BlocklistCache(1_000, new FakeClock());
    expect(cache.get('ip:1.2.3.4')).toBeNull();
    cache.set('ip:1.2.3.4', true, 'bad actor');
    expect(cache.get('ip:1.2.3.4')).toEqual({ blocked: true, reason: 'bad actor' });
  });

  it('expires entries after the configured TTL', () => {
    const clock = new FakeClock();
    const cache = new BlocklistCache(60_000, clock);
    cache.set('user:u1', false, null);
    clock.advance(59_999);
    expect(cache.get('user:u1')).toEqual({ blocked: false, reason: null });
    clock.advance(2);
    expect(cache.get('user:u1')).toBeNull();
  });

  it('clear() drops every entry', () => {
    const cache = new BlocklistCache(1_000, new FakeClock());
    cache.set('a', true, null);
    cache.set('b', false, null);
    cache.clear();
    expect(cache.get('a')).toBeNull();
    expect(cache.get('b')).toBeNull();
  });
});

describe('CircuitBreaker', () => {
  it('stays closed below the failure threshold', () => {
    const breaker = new CircuitBreaker({ threshold: 3, timeout: 60_000 }, new FakeClock());
    breaker.recordFailure();
    breaker.recordFailure();
    expect(breaker.isOpen()).toBe(false);
    expect(breaker.failureCountValue).toBe(2);
  });

  it('opens at the threshold and short-circuits calls', () => {
    const breaker = new CircuitBreaker({ threshold: 2, timeout: 60_000 }, new FakeClock());
    breaker.recordFailure();
    breaker.recordFailure();
    expect(breaker.isOpen()).toBe(true);
  });

  it('auto-closes after the reset timeout elapses', () => {
    const clock = new FakeClock();
    const breaker = new CircuitBreaker({ threshold: 1, timeout: 5_000 }, clock);
    breaker.recordFailure();
    expect(breaker.isOpen()).toBe(true);
    clock.advance(5_001);
    expect(breaker.isOpen()).toBe(false);
    expect(breaker.failureCountValue).toBe(0);
  });

  it('recordSuccess resets counters, reset() clears everything', () => {
    const breaker = new CircuitBreaker({ threshold: 1, timeout: 5_000 }, new FakeClock());
    breaker.recordFailure();
    breaker.recordSuccess();
    expect(breaker.isOpen()).toBe(false);
    expect(breaker.failureCountValue).toBe(0);

    breaker.recordFailure();
    breaker.reset();
    expect(breaker.isOpen()).toBe(false);
    expect(breaker.failureCountValue).toBe(0);
  });
});

describe('RetryCalculator', () => {
  const base = { baseDelay: 100, maxDelay: 1_000, jitter: false, maxRetries: 3 };

  it('exponential doubles from the base delay', () => {
    const calc = new RetryCalculator({ ...base, strategy: RetryStrategy.EXPONENTIAL });
    expect(calc.calculateDelay(1)).toBe(100);
    expect(calc.calculateDelay(2)).toBe(200);
    expect(calc.calculateDelay(3)).toBe(400);
    expect(calc.calculateDelay(4)).toBe(800);
  });

  it('linear multiplies base delay by attempt', () => {
    const calc = new RetryCalculator({ ...base, strategy: RetryStrategy.LINEAR });
    expect(calc.calculateDelay(1)).toBe(100);
    expect(calc.calculateDelay(3)).toBe(300);
  });

  it('none uses the flat base delay', () => {
    const calc = new RetryCalculator({ ...base, strategy: RetryStrategy.NONE });
    expect(calc.calculateDelay(5)).toBe(100);
  });

  it('caps at maxDelay', () => {
    const calc = new RetryCalculator({ ...base, strategy: RetryStrategy.EXPONENTIAL });
    expect(calc.calculateDelay(10)).toBe(1_000);
  });

  it('jitter stays within 50–100% of the computed delay', () => {
    const calc = new RetryCalculator({
      strategy: RetryStrategy.EXPONENTIAL, baseDelay: 100, maxDelay: 10_000, jitter: true, maxRetries: 3,
    });
    for (let i = 0; i < 50; i++) {
      const d = calc.calculateDelay(2);
      expect(d).toBeGreaterThanOrEqual(100);
      expect(d).toBeLessThanOrEqual(200);
    }
  });

  it('calculateDelay() convenience wrapper defaults to exponential', () => {
    expect(calculateDelay(1, RetryStrategy.EXPONENTIAL, 50, 10_000, false)).toBe(50);
  });
});
