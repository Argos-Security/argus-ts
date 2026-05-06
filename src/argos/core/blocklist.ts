/** Blocklist management module. */

import type { BlocklistEntry, BlockStatus } from '../models';

export class BlocklistManager {
  constructor(private requestFn: <T = unknown>(method: string, endpoint: string, data?: Record<string, unknown>, params?: Record<string, string>) => Promise<T>) {}

  async isBlocked(ip: string): Promise<{ blocked: boolean; reason: string }> {
    const response = await this.requestFn<{ blocked: boolean; reason: string }>(
      'GET',
      '/api/v1/admin/blocklist/ip/check',
      undefined,
      { ip }
    );
    return { blocked: response.blocked, reason: response.reason };
  }

  async isUserBlocked(userId: string): Promise<{ blocked: boolean; reason: string }> {
    const response = await this.requestFn<{ blocked: boolean; reason: string }>(
      'GET',
      '/api/v1/admin/blocklist/user/check',
      undefined,
      { user_id: userId }
    );
    return { blocked: response.blocked, reason: response.reason };
  }

  async getAll(): Promise<BlocklistEntry[]> {
    const response = await this.requestFn<BlocklistEntry[]>('GET', '/api/v1/admin/blocklist');
    return response;
  }

  async blockIP(ip: string, environmentId: string, reason?: string): Promise<BlocklistEntry> {
    const data: Record<string, unknown> = {
      type: 'ip',
      value: ip,
      environment_id: environmentId,
    };
    if (reason) {
      data.reason = reason;
    }

    return this.requestFn<BlocklistEntry>('POST', '/api/v1/admin/blocklist', data);
  }

  async blockUser(userId: string, environmentId: string, reason?: string): Promise<BlocklistEntry> {
    const data: Record<string, unknown> = {
      type: 'user',
      value: userId,
      environment_id: environmentId,
    };
    if (reason) {
      data.reason = reason;
    }

    return this.requestFn<BlocklistEntry>('POST', '/api/v1/admin/blocklist', data);
  }

  async unblock(entryId: string): Promise<void> {
    await this.requestFn<void>('DELETE', `/api/v1/admin/blocklist/${entryId}`);
  }

  async checkAccess(ip?: string, userId?: string): Promise<BlockStatus> {
    const status: BlockStatus = {
      ip_blocked: false,
      ip_reason: '',
      user_blocked: false,
      user_reason: '',
      blocked: false,
      block_reason: '',
    };

    if (ip) {
      const result = await this.isBlocked(ip);
      if (result.blocked) {
        status.ip_blocked = true;
        status.ip_reason = result.reason;
        status.blocked = true;
        status.block_reason = result.reason;
      }
    }

    if (userId) {
      const result = await this.isUserBlocked(userId);
      if (result.blocked) {
        status.user_blocked = true;
        status.user_reason = result.reason;
        status.blocked = true;
        if (!status.block_reason) {
          status.block_reason = result.reason;
        } else {
          status.block_reason = `${status.block_reason}; ${result.reason}`;
        }
      }
    }

    return status;
  }
}