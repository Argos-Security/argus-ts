import { describe, expect, it } from 'vitest';
import {
  extractClientIp, isIpInCidr, normalizeIp,
} from '../../src/utils/ip';

describe('normalizeIp', () => {
  it('strips IPv4-mapped IPv6 prefixes', () => {
    expect(normalizeIp('::ffff:127.0.0.1')).toBe('127.0.0.1');
    expect(normalizeIp('203.0.113.1')).toBe('203.0.113.1');
  });
});

describe('isIpInCidr', () => {
  it('matches exact IPs', () => {
    expect(isIpInCidr('203.0.113.1', '203.0.113.1')).toBe(true);
    expect(isIpInCidr('203.0.113.2', '203.0.113.1')).toBe(false);
  });

  it('matches IPv4 CIDR ranges', () => {
    expect(isIpInCidr('10.1.2.3', '10.0.0.0/8')).toBe(true);
    expect(isIpInCidr('11.1.2.3', '10.0.0.0/8')).toBe(false);
    expect(isIpInCidr('192.168.5.4', '192.168.0.0/16')).toBe(true);
    expect(isIpInCidr('192.169.5.4', '192.168.0.0/16')).toBe(false);
  });

  it('handles the /0 wildcard', () => {
    expect(isIpInCidr('8.8.8.8', '0.0.0.0/0')).toBe(true);
  });

  it('supports /128 exact IPv6 matches', () => {
    expect(isIpInCidr('2001:db8::1', '2001:db8::1/128')).toBe(true);
    expect(isIpInCidr('2001:db8::2', '2001:db8::1/128')).toBe(false);
  });

  it('rejects prefix-only / cross-family / malformed CIDRs', () => {
    expect(isIpInCidr('10.0.0.1', '10.0.0.0')).toBe(false);
    expect(isIpInCidr('10.0.0.1', '2001:db8::/32')).toBe(false);
    expect(isIpInCidr('2001:db8::1', '10.0.0.0/8')).toBe(false);
  });
});

describe('extractClientIp', () => {
  it('uses the direct IP when no proxies are trusted', () => {
    expect(extractClientIp('203.0.113.9', '1.2.3.4', '5.6.7.8')).toBe('203.0.113.9');
  });

  it('ignores forwarded headers from untrusted peers', () => {
    expect(extractClientIp('203.0.113.9', '1.2.3.4', '5.6.7.8', ['10.0.0.0/8']))
      .toBe('203.0.113.9');
  });

  it('walks X-Forwarded-For and returns the first untrusted hop', () => {
    expect(extractClientIp(
      '10.0.0.5',
      '198.51.100.7, 10.0.0.4, 10.0.0.6',
      undefined,
      ['10.0.0.0/8'],
    )).toBe('198.51.100.7');
  });

  it('falls back to X-Real-IP when X-Forwarded-For is absent', () => {
    expect(extractClientIp('10.0.0.5', undefined, '198.51.100.8', ['10.0.0.0/8']))
      .toBe('198.51.100.8');
  });

  it('returns the direct IP when forwarded values are invalid', () => {
    expect(extractClientIp('10.0.0.5', 'not-an-ip', 'also-bad', ['10.0.0.0/8']))
      .toBe('10.0.0.5');
  });

  it('normalizes IPv4-mapped addresses and defaults unknown', () => {
    expect(extractClientIp('::ffff:127.0.0.1', undefined, undefined)).toBe('127.0.0.1');
    expect(extractClientIp('', undefined, undefined)).toBe('unknown');
  });
});
