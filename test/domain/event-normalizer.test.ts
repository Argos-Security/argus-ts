import { describe, expect, it } from 'vitest';
import { normalizeEventPayload, normalizeMetadata } from '../../src/domain/events/event-normalizer';
import { ArgosValidationError } from '../../src/domain/errors';

describe('normalizeMetadata', () => {
  it('fills env_id, schema_version, externalID and client_ip from the payload actor', () => {
    const meta = normalizeMetadata(
      { actor: { ip: '203.0.113.9', user_id: 'u-1', ua: 'curl/8' } },
      undefined,
      'env-123',
    );
    expect(meta).toMatchObject({
      env_id: 'env-123',
      schema_version: '2',
      client_ip: '203.0.113.9',
      externalID: 'u-1',
      userAgent: 'curl/8',
    });
  });

  it('prefers explicit metadata over payload-derived values', () => {
    const meta = normalizeMetadata(
      { user_id: 'payload-user', actor: { ip: '1.1.1.1', ua: 'payload-ua' } },
      { client_ip: '198.51.100.7', externalID: 'meta-user', userAgent: 'meta-ua', env_id: 'env-meta' },
      'env-default',
    );
    expect(meta.client_ip).toBe('198.51.100.7');
    expect(meta.externalID).toBe('meta-user');
    expect(meta.userAgent).toBe('meta-ua');
    expect(meta.env_id).toBe('env-meta');
  });

  it('maps legacy ipAddress / external_id / user_agent aliases', () => {
    const meta = normalizeMetadata({}, {
      ipAddress: '192.0.2.4',
      external_id: 'legacy-user',
      user_agent: 'legacy-ua',
    }, 'env-1');
    expect(meta.client_ip).toBe('192.0.2.4');
    expect(meta.externalID).toBeUndefined();
    expect(meta.external_id).toBe('legacy-user');
    expect(meta.userAgent).toBe('legacy-ua');
  });

  it('falls back to anonymous and omits env_id when no environment is known', () => {
    const meta = normalizeMetadata({}, undefined, '');
    expect(meta.externalID).toBe('anonymous');
    expect(meta.env_id).toBeUndefined();
    expect(meta.schema_version).toBe('2');
  });

  it('reads a top-level ip_address payload field', () => {
    expect(normalizeMetadata({ ip_address: '203.0.113.20' }, undefined, 'e').client_ip)
      .toBe('203.0.113.20');
  });

  it('does not mutate the caller metadata object', () => {
    const meta: Record<string, string> = { source: 'x' };
    normalizeMetadata({}, meta, 'env');
    expect(meta).toEqual({ source: 'x' });
  });
});


describe('normalizeEventPayload', () => {
  it('maps a flat event into the v2 envelope with documented defaults', () => {
    const out = normalizeEventPayload(
      { event_type: 'login', user_id: 'u1', status: 'success' },
      { client_ip: '203.0.113.5' },
      { now: '2026-01-01T00:00:00.000Z' },
    );
    expect(out).toEqual({
      schema_version: 2,
      event: { type: 'login', method: 'POST', path: '/', timestamp: '2026-01-01T00:00:00.000Z', status: 'success' },
      actor: { ip: '203.0.113.5', user_id: 'u1', ua: '' },
      data: { query: {}, headers: {}, body: '{}', body_encoding: 'json' },
    });
  });

  it('prefers explicit event fields and actor values', () => {
    const out = normalizeEventPayload({
      type: 'http_request', method: 'DELETE', path: '/api/x/1', timestamp: '2026-02-02T00:00:00Z',
      actor: { ip: '198.51.100.4', user_id: 'u9', ua: 'curl' },
    }, {});
    expect(out.event).toMatchObject({ type: 'http_request', method: 'DELETE', path: '/api/x/1' });
    expect(out.actor).toMatchObject({ ip: '198.51.100.4', user_id: 'u9', ua: 'curl' });
  });

  it('reads ip_address and user_agent aliases', () => {
    const out = normalizeEventPayload(
      { event_type: 'login', ip_address: '203.0.113.20', user_agent: 'ua-1' },
      {},
    );
    expect(out.actor).toMatchObject({ ip: '203.0.113.20', ua: 'ua-1', user_id: 'anonymous' });
  });

  it('preserves unmapped flat fields inside data.body', () => {
    const out = normalizeEventPayload(
      { event_type: 'checkout', user_id: 'u1', amount: 42 },
      { client_ip: '203.0.113.5' },
    );
    expect(JSON.parse((out.data as Record<string, string>).body)).toEqual({ amount: 42 });
  });

  it('rejects a flat event without an IP', () => {
    expect(() => normalizeEventPayload({ event_type: 'login' }, {})).toThrow(ArgosValidationError);
    expect(() => normalizeEventPayload({ event_type: 'login' }, {})).toThrow(/actor\.ip/);
  });

  it('validates required v2 fields and fills actor.ip from metadata', () => {
    const out = normalizeEventPayload({
      event: { type: 'http_request', method: 'GET', path: '/x' },
      actor: {},
    }, { client_ip: '203.0.113.7' });
    expect((out.actor as Record<string, unknown>).ip).toBe('203.0.113.7');
    expect(out.schema_version).toBe(2);

    expect(() => normalizeEventPayload({
      event: { type: 'http_request', path: '/x' },
      actor: { ip: '203.0.113.7' },
    }, {})).toThrow(/event\.method/);
    expect(() => normalizeEventPayload({ event: {}, actor: { ip: '1.2.3.4' } }, {}))
      .toThrow(/event\.type/);
    expect(() => normalizeEventPayload({ event: { type: 't', method: 'GET', path: '/' }, actor: {} }, {}))
      .toThrow(/actor\.ip/);
  });

  it('does not mutate the caller payload', () => {
    const payload = { event_type: 'login', user_id: 'u1' };
    normalizeEventPayload(payload, { client_ip: '203.0.113.5' });
    expect(payload).toEqual({ event_type: 'login', user_id: 'u1' });
  });
});
