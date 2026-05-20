/** Default [[SpecSource]] — fetches the OpenAPI document via the
 *  shared transport (so it picks up SDK headers + retry behaviour). */

import type { SpecSource } from '../../ports/outbound/spec-source';
import type { ArgosTransport } from '../../ports/outbound/transport';
import { isSuccess } from '../../ports/outbound/transport';

export class FetchSpecSource implements SpecSource {
  constructor(private transport: ArgosTransport) {}

  async fetch(): Promise<string | null> {
    const res = await this.transport.send({ method: 'GET', endpoint: '/api/v1/spec' });
    if (!isSuccess(res)) return null;
    let envelope: unknown;
    try { envelope = JSON.parse(res.body); }
    catch { return null; }
    if (!envelope || typeof envelope !== 'object') return null;
    const raw = (envelope as Record<string, unknown>).spec;
    if (raw == null) return null;
    if (typeof raw === 'string') return raw.length > 0 ? raw : null;
    return JSON.stringify(raw);
  }
}
