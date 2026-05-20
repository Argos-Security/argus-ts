/** Best-effort env_id detection via `GET /api/v1/me`. Fired by the
 *  composition root at construction. */

import type { ArgosTransport } from '../../ports/outbound/transport';
import type { Diagnostics } from '../../ports/outbound/diagnostics';
import { isSuccess } from '../../ports/outbound/transport';
import { ResponseInterpreter } from '../services/response-interpreter';

export class DetectEnvironmentUseCase {
  constructor(
    private transport: ArgosTransport,
    private setEnv:    (id: string) => void,
    private getEnv:    () => string,
    private diag:      Diagnostics,
  ) {}

  async execute(): Promise<void> {
    if (this.getEnv()) return;
    try {
      const res = await this.transport.send({ method: 'GET', endpoint: '/api/v1/me' });
      if (!isSuccess(res)) return;
      const data = ResponseInterpreter.interpret(res) as { environment_id?: string };
      if (data.environment_id) {
        this.setEnv(data.environment_id);
        this.diag.info('Auto-detected environmentId:', data.environment_id);
      }
    } catch (e) {
      this.diag.warn('Could not auto-detect environmentId:', e);
    }
  }
}
