import type { ArgosTransport } from '../../ports/outbound/transport';
import { ResponseInterpreter } from '../services/response-interpreter';

export class GetDecisionUseCase {
  constructor(private transport: ArgosTransport) {}

  async execute(eventId: string): Promise<{ verdict: string; reason: string }> {
    const res  = await this.transport.send({
      method: 'GET',
      endpoint: `/api/v1/events/${encodeURIComponent(eventId)}/decision`,
    });
    const data = ResponseInterpreter.interpret(res) as { verdict?: string; reason?: string };
    return { verdict: data.verdict ?? 'pending', reason: data.reason ?? '' };
  }
}
