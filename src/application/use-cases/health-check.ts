import type { ArgosTransport } from '../../ports/outbound/transport';
import { isSuccess } from '../../ports/outbound/transport';
import { ResponseInterpreter } from '../services/response-interpreter';

export class HealthCheckUseCase {
  constructor(private transport: ArgosTransport) {}

  async execute(): Promise<Record<string, unknown>> {
    try {
      const res = await this.transport.send({ method: 'GET', endpoint: '/health' });
      if (!isSuccess(res)) {
        // For health-check, return empty object on failure rather than throwing
        return {};
      }
      return ResponseInterpreter.interpret(res);
    } catch {
      // A health probe must never throw: unreachable = unhealthy, not a crash.
      return {};
    }
  }
}
