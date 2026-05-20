/** Add / remove / list blocklist entries. */

import type { BlocklistEntry } from '../../domain/models/blocklist';
import type { ArgosTransport } from '../../ports/outbound/transport';
import { ResponseInterpreter } from '../services/response-interpreter';

export class BlockEntityUseCase {
  constructor(private transport: ArgosTransport) {}

  async blockIP(ip: string, envId: string, reason?: string): Promise<BlocklistEntry> {
    const body: Record<string, unknown> = { type: 'ip', value: ip, environment_id: envId };
    if (reason) body.reason = reason;
    const res = await this.transport.send({ method: 'POST', endpoint: '/api/v1/admin/blocklist', body });
    return ResponseInterpreter.interpret(res) as unknown as BlocklistEntry;
  }

  async blockUser(userId: string, envId: string, reason?: string): Promise<BlocklistEntry> {
    const body: Record<string, unknown> = { type: 'user', value: userId, environment_id: envId };
    if (reason) body.reason = reason;
    const res = await this.transport.send({ method: 'POST', endpoint: '/api/v1/admin/blocklist', body });
    return ResponseInterpreter.interpret(res) as unknown as BlocklistEntry;
  }

  async unblock(entryId: string): Promise<void> {
    const res = await this.transport.send({
      method: 'DELETE',
      endpoint: `/api/v1/admin/blocklist/${encodeURIComponent(entryId)}`,
    });
    ResponseInterpreter.interpret(res);
  }

  async list(): Promise<BlocklistEntry[]> {
    const res = await this.transport.send({ method: 'GET', endpoint: '/api/v1/admin/blocklist' });
    const data = ResponseInterpreter.interpret(res);
    return Array.isArray(data) ? data as BlocklistEntry[] : [];
  }
}
