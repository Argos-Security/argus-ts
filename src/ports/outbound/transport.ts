/** Outbound transport port: how the application layer talks to the
 *  Argos gateway. Default adapter is [[FetchArgosTransport]]; tests
 *  supply in-memory implementations. */

export interface TransportRequest {
  method:        'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  endpoint:      string;
  body?:         Record<string, unknown> | unknown[];
  query?:        Record<string, string>;
  extraHeaders?: Record<string, string>;
}

export interface TransportResponse {
  status:           number;
  body:             string;
  retryAfterSecs?:  number;
}

export interface ArgosTransport {
  send(request: TransportRequest): Promise<TransportResponse>;
}

export function isSuccess(r: TransportResponse): boolean {
  return r.status >= 200 && r.status < 300;
}
