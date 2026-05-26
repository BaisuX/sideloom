interface PushContentInput {
  content: string;
  deviceId?: string;
  correlationId: string;
  name?: string;
  format: 'markdown';
}

interface RegisterResponse {
  clientId: string;
  token: string;
  role: string;
}

interface PushResponse {
  delivery?: unknown;
  pushRecordId?: string;
  kanban?: unknown;
}

interface PushError {
  error: {
    code: string;
    message: string;
  };
}

function normalizeBaseUrl(raw: string): string {
  let url = raw.replace(/\/+$/, '');
  if (!url.endsWith('/api')) {
    url = url + '/api';
  }
  return url;
}

export default class GatewayClient {
  readonly baseUrl: string;
  private readonly authHeader: HeadersInit;

  constructor(baseUrl: string, apiToken: string) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.authHeader = { Authorization: `Bearer ${apiToken}` };
  }

  async registerProducer(
    name: string,
    apiToken?: string
  ): Promise<RegisterResponse> {
    return this.post<RegisterResponse>('/devices/register', {
      name,
      role: 'producer',
      apiToken,
    });
  }

  async pushContent(
    input: PushContentInput
  ): Promise<PushResponse> {
    return this.post<PushResponse>('/push', input);
  }

  async getDeliveryStatus(id: string): Promise<unknown> {
    const url = `${this.baseUrl}/push-records/${encodeURIComponent(id)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: this.authHeader,
    });
    return this.handleResponse(res);
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        ...this.authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return this.handleResponse<T>(res);
  }

  private async handleResponse<T>(res: Response): Promise<T> {
    if (!res.ok) {
      const body = await this.parseBody<PushError>(res);
      const code = body?.error?.code;
      const msg = body?.error?.message ?? res.statusText;
      throw new Error(code ? `[${code}] ${msg}` : msg);
    }
    return this.parseBody<T>(res);
  }

  private async parseBody<T>(res: Response): Promise<T> {
    const text = await res.text();
    if (!text) {
      return undefined as unknown as T;
    }
    return JSON.parse(text) as T;
  }
}