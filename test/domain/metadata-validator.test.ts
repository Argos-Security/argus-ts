import { describe, expect, it } from 'vitest';
import {
  validateIP, validateMetadata, validateRFC3339, validateUUID,
} from '../../src/domain/validation/metadata-validator';
import { ArgosValidationError } from '../../src/domain/errors';

describe('field validators', () => {
  it('validateRFC3339 accepts RFC3339 timestamps and empty values', () => {
    expect(validateRFC3339('')).toBe(true);
    expect(validateRFC3339('2026-01-02T03:04:05Z')).toBe(true);
    expect(validateRFC3339('2026-01-02')).toBe(false);
    expect(validateRFC3339('not a date')).toBe(false);
  });

  it('validateIP accepts IPv4 and IPv6, rejects garbage', () => {
    expect(validateIP('')).toBe(true);
    expect(validateIP('192.0.2.1')).toBe(true);
    expect(validateIP('::1')).toBe(true);
    expect(validateIP('2001:db8::1')).toBe(true);
    expect(validateIP('999.1.1.1')).toBe(false);
    expect(validateIP('localhost')).toBe(false);
  });

  it('validateUUID accepts canonical UUIDs only', () => {
    expect(validateUUID('')).toBe(true);
    expect(validateUUID('f5256970-7c07-78c5-3a85-203022e59a95')).toBe(true);
    expect(validateUUID('not-a-uuid')).toBe(false);
    expect(validateUUID('f5256970-7c07-78c5-3a85')).toBe(false);
  });
});

describe('validateMetadata', () => {
  it('accepts a fully-populated valid metadata object', () => {
    expect(() => validateMetadata({
      externalID: 'user-1',
      env_id: 'f5256970-7c07-78c5-3a85-203022e59a95',
      client_ip: '203.0.113.5',
      timestamp: '2026-01-01T00:00:00Z',
      userAgent: 'curl/8.0',
      sessionID: 'session-1',
    })).not.toThrow();
  });

  it('requires a non-empty externalID', () => {
    expect(() => validateMetadata({})).toThrow(ArgosValidationError);
    try {
      validateMetadata({});
    } catch (e) {
      const err = e as ArgosValidationError;
      expect(err.statusCode).toBe(400);
      expect(err.response).toContain('externalID');
    }
  });

  it('rejects an externalID longer than 512 chars', () => {
    expect(() => validateMetadata({ externalID: 'x'.repeat(513) })).toThrow(/Validation failed/);
  });

  it('rejects a malformed env_id UUID', () => {
    expect(() => validateMetadata({ externalID: 'u', env_id: 'env-1' })).toThrow(ArgosValidationError);
  });

  it('rejects a malformed client_ip', () => {
    expect(() => validateMetadata({ externalID: 'u', client_ip: '127.0.0.999' })).toThrow(ArgosValidationError);
  });

  it('rejects a non-RFC3339 timestamp', () => {
    expect(() => validateMetadata({ externalID: 'u', timestamp: '01/01/2026' })).toThrow(ArgosValidationError);
  });

  it('rejects over-long userAgent and sessionID', () => {
    expect(() => validateMetadata({ externalID: 'u', userAgent: 'a'.repeat(1025) })).toThrow(ArgosValidationError);
    expect(() => validateMetadata({ externalID: 'u', sessionID: 'a'.repeat(257) })).toThrow(ArgosValidationError);
  });

  it('accepts legacy snake_case aliases', () => {
    expect(() => validateMetadata({
      external_id: 'legacy', environment_id: 'f5256970-7c07-78c5-3a85-203022e59a95',
      ipAddress: '203.0.113.5', time: '2026-01-01T00:00:00Z',
      user_agent: 'ua', session_id: 'sid',
    })).not.toThrow();
  });
});
