/** In-memory TTL cache of blocklist lookups. Time is read via [[Clock]]
 *  so tests can skip forward without sleeping. */

import type { Clock } from '../../ports/outbound/clock';
import { SystemClock } from '../../ports/outbound/clock';

interface Entry {
  blocked:   boolean;
  reason:    string | null;
  expiresAt: number;
}

export class BlocklistCache {
  private entries = new Map<string, Entry>();

  constructor(
    public ttlMs: number,
    private clock: Clock = new SystemClock(),
  ) {}

  get(key: string): { blocked: boolean; reason: string | null } | null {
    const e = this.entries.get(key);
    if (!e) return null;
    if (this.clock.now() > e.expiresAt) {
      this.entries.delete(key);
      return null;
    }
    return { blocked: e.blocked, reason: e.reason };
  }

  set(key: string, blocked: boolean, reason: string | null): void {
    this.entries.set(key, {
      blocked,
      reason,
      expiresAt: this.clock.now() + this.ttlMs,
    });
  }

  clear(): void { this.entries.clear(); }
}
