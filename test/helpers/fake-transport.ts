import type {
  ArgosTransport,
  TransportRequest,
  TransportResponse,
} from '../../src/ports/outbound/transport';

export type Handler = (req: TransportRequest) => TransportResponse | Promise<TransportResponse>;

/** In-memory transport implementing the outbound port. Records every request
 *  so tests can assert on wire shape without touching the network. */
export class FakeTransport implements ArgosTransport {
  readonly requests: TransportRequest[] = [];
  handler: Handler;

  constructor(handler?: Handler) {
    this.handler = handler ?? (() => ({ status: 200, body: '{}' }));
  }

  async send(request: TransportRequest): Promise<TransportResponse> {
    this.requests.push(request);
    return this.handler(request);
  }

  get lastRequest(): TransportRequest | undefined {
    return this.requests.at(-1);
  }
}

export function jsonResponse(value: unknown, status = 200): TransportResponse {
  return { status, body: JSON.stringify(value) };
}
