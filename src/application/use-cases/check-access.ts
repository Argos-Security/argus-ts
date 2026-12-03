/** Decides whether an IP / user is currently blocked. */

import type { BlocklistCache } from '../../domain/caching';
import type { CircuitBreaker } from '../../domain/resilience';
import { emptyBlockStatus, type BlockStatus } from '../../domain/models/blocklist';
import type { ArgosTransport } from '../../ports/outbound/transport';
import { ResponseInterpreter } from '../services/response-interpreter';

export class CheckAccessUseCase {
  constructor(
    private transport: ArgosTransport,
    private cache:     BlocklistCache,
    private breaker:   CircuitBreaker,
  ) {}

  isIpBlocked(ip: string): Promise<{ blocked: boolean; reason: string }> {
    return this.query(`ip:${ip}`, '/api/v1/admin/blocklist/ip/check', { ip });
  }

  isUserBlocked(userId: string): Promise<{ blocked: boolean; reason: string }> {
    return this.query(`user:${userId}`, '/api/v1/admin/blocklist/user/check', { user_id: userId });
  }

  async checkAccess(ip?: string, userId?: string): Promise<BlockStatus> {
    const status = emptyBlockStatus();

    if (ip) {
      const r = await this.isIpBlocked(ip);
      if (r.blocked) {
        status.ip_blocked = true; status.ip_reason = r.reason;
        status.blocked    = true; status.block_reason = r.reason;
      }
    }
    if (userId) {
      const r = await this.isUserBlocked(userId);
      if (r.blocked) {
        status.user_blocked = true; status.user_reason = r.reason;
        status.blocked = true;
        status.block_reason = status.block_reason
          ? `${status.block_reason}; ${r.reason}`
          : r.reason;
      }
    }
    return status;
  }

  private async query(
    cacheKey: string,
    endpoint: string,
    params:   Record<string, string>,
  ): Promise<{ blocked: boolean; reason: string }> {
    const cached = this.cache.get(cacheKey);
    if (cached) return { blocked: cached.blocked, reason: cached.reason ?? '' };
    if (this.breaker.isOpen()) return { blocked: false, reason: '' };

    try {
      const res = await this.transport.send({ method: 'GET', endpoint, query: params });
      const data = ResponseInterpreter.interpret(res) as { blocked?: boolean; reason?: string };
      const blocked = data.blocked ?? false;
      const reason  = data.reason ?? '';
      this.breaker.recordSuccess();
      this.cache.set(cacheKey, blocked, reason);
      return { blocked, reason };
    } catch {
      // Fail open, but feed the breaker so repeated outages short-circuit.
      this.breaker.recordFailure();
      return { blocked: false, reason: '' };
    }
  }
}
