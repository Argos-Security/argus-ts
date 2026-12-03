import { describe, expect, it } from 'vitest';
import { DEFAULTS, mergeDefaults } from '../../src/domain/configuration/config';

describe('configuration', () => {
  it('exposes the documented defaults (README configuration table)', () => {
    expect(DEFAULTS.baseURL).toBe('https://api.argossecops.com');
    expect(DEFAULTS.timeout).toBe(30_000);
    expect(DEFAULTS.maxRetries).toBe(3);
    expect(DEFAULTS.autoBlockOnBlock).toBe(false);
    expect(DEFAULTS.autoBlockTTL).toBe(3_600_000);
    expect(DEFAULTS.blocklistCacheTtl).toBe(60_000);
    expect(DEFAULTS.specCacheTtl).toBe(3_600_000);
    expect(DEFAULTS.queueSize).toBe(1_000);
    expect(DEFAULTS.flushInterval).toBe(5_000);
    expect(DEFAULTS.circuitBreakerThreshold).toBe(5);
    expect(DEFAULTS.circuitBreakerTimeout).toBe(60_000);
    expect(DEFAULTS.retryStrategy).toBe('exponential');
    expect(DEFAULTS.environmentId).toBe('');
  });

  it('merges user options over defaults without dropping unset fields', () => {
    const cfg = mergeDefaults({ apiKey: 'k', timeout: 10, autoBlockOnBlock: true });
    expect(cfg.apiKey).toBe('k');
    expect(cfg.timeout).toBe(10);
    expect(cfg.autoBlockOnBlock).toBe(true);
    expect(cfg.maxRetries).toBe(DEFAULTS.maxRetries);
  });

  it('keeps an explicitly empty environmentId (auto-detection path)', () => {
    expect(mergeDefaults({ apiKey: 'k', environmentId: '' }).environmentId).toBe('');
  });
});
