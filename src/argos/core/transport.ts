/** HTTP transport layer for Argos API. */

export interface TransportConfig {
  baseURL: string;
  timeout: number;
  headers: Record<string, string>;
}

export class TransportError extends Error {
  constructor(message: string, public statusCode?: number, public response?: string) {
    super(message);
    this.name = 'TransportError';
  }
}

export interface TransportResponse {
  statusCode: number;
  body: string;
  headers: Record<string, string>;
}

export class HTTPTransport {
  constructor(public config: TransportConfig) {}

  async request<T = unknown>(
    method: string,
    endpoint: string,
    jsonData?: Record<string, unknown>,
    params?: Record<string, string>
  ): Promise<T> {
    const url = new URL(endpoint, this.config.baseURL);

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        url.searchParams.append(key, value);
      });
    }

    const response = await fetch(url.toString(), {
      method,
      headers: this.config.headers,
      body: jsonData ? JSON.stringify(jsonData) : undefined,
      signal: AbortSignal.timeout(this.config.timeout),
    });

    const body = await response.text();
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });

    if (!response.ok) {
      throw new TransportError(
        `Transport error: ${response.status}`,
        response.status,
        body
      );
    }

    return JSON.parse(body) as T;
  }

  async get<T = unknown>(
    endpoint: string,
    params?: Record<string, string>
  ): Promise<T> {
    return this.request<T>('GET', endpoint, undefined, params);
  }

  async post<T = unknown>(
    endpoint: string,
    jsonData?: Record<string, unknown>
  ): Promise<T> {
    return this.request<T>('POST', endpoint, jsonData);
  }

  async delete<T = unknown>(endpoint: string): Promise<T> {
    return this.request<T>('DELETE', endpoint);
  }
}