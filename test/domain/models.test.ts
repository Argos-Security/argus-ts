import { describe, expect, it } from 'vitest';
import {
  Decision, InvalidVerdictError, isAllowed, isBlocked, isPending,
} from '../../src/domain/models/decision';
import { Event, normalizeEventResponse } from '../../src/domain/models/event';
import { Verdict, VERDICT_BLOCK } from '../../src/domain/models/verdict';
import { emptyBlockStatus } from '../../src/domain/models/blocklist';

describe('Decision', () => {
  it('normalizes verdict case', () => {
    expect(new Decision({ verdict: 'BLOCK' }).verdict).toBe('block');
    expect(new Decision({ verdict: 'Allow' }).isAllowed).toBe(true);
  });

  it('rejects unknown verdicts with InvalidVerdictError', () => {
    expect(() => new Decision({ verdict: 'nope' })).toThrow(InvalidVerdictError);
  });

  it('defaults reason to an empty string and serializes', () => {
    const d = new Decision({ verdict: 'pending' });
    expect(d.reason).toBe('');
    expect(d.toDict()).toEqual({ verdict: 'pending', reason: '' });
  });

  it('fromAPI defaults a missing verdict to pending', () => {
    expect(Decision.fromAPI({}).isPending).toBe(true);
  });

  it('helper predicates agree with getters', () => {
    const allow = new Decision({ verdict: 'allow' });
    const block = new Decision({ verdict: 'block' });
    const pending = new Decision({ verdict: 'pending' });
    expect([isAllowed(allow), isBlocked(block), isPending(pending)]).toEqual([true, true, true]);
  });
});

describe('Event', () => {
  it('maps API aliases into normalized fields', () => {
    const e = new Event({ event_id: 'e1', sessionID: 's1' } as unknown as Record<string, unknown>);
    expect(e.id).toBe('e1');
    expect(e.eventId).toBe('e1');
  });

  it('derives verdict from signal, then decision.verdict, then pending', () => {
    expect(new Event({ signal: 'block' }).verdict).toBe('block');
    expect(new Event({ decision: { verdict: 'allow' } }).verdict).toBe('allow');
    expect(new Event({}).verdict).toBe('pending');
  });

  it('normalizeEventResponse maps id/created_at/verdict aliases', () => {
    const e = normalizeEventResponse({
      id: 'id-1', event_id: 'evt-1', sessionID: 'sess-1',
      environmentID: 'env-1', created_at: '2026-01-01T00:00:00Z',
      verdict: 'BLOCK', anomaly_score: 0.9,
      payload: { event_type: 'login' },
    });
    expect(e.id).toBe('id-1');
    expect(e.sessionId).toBe('sess-1');
    expect(e.environmentId).toBe('env-1');
    expect(e.time).toBe('2026-01-01T00:00:00Z');
    expect(e.verdict).toBe('BLOCK');
    expect(e.anomalyScore).toBe(0.9);
    expect(e.eventType).toBe('login');
  });

  it('eventType is unknown without a payload', () => {
    expect(new Event({}).eventType).toBe('unknown');
  });
});

describe('Verdict', () => {
  it('detects BLOCK case-insensitively', () => {
    expect(Verdict.isBlock('block')).toBe(true);
    expect(Verdict.isBlock(VERDICT_BLOCK)).toBe(true);
    expect(Verdict.isBlock('allow')).toBe(false);
    expect(Verdict.isBlock(null)).toBe(false);
    expect(Verdict.isBlock(undefined)).toBe(false);
  });
});

describe('emptyBlockStatus', () => {
  it('defaults to not blocked', () => {
    expect(emptyBlockStatus()).toEqual({
      ip_blocked: false, ip_reason: '', user_blocked: false,
      user_reason: '', blocked: false, block_reason: '',
    });
  });
});
