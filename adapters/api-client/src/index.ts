import type {
  Display,
  Kanban,
  Delivery,
  PairDeviceRequest,
  PairDeviceResponse,
  ApiErrorBody,
} from "@sideloom/shared";

export type SideloomClientConfig = {
  baseUrl: string;
  token?: string;
};

type CreateKanbanInput = {
  name: string;
  type?: string;
  content?: string;
  config?: Record<string, unknown>;
};

type UpdateKanbanInput = Partial<CreateKanbanInput> & { version?: number };

type PushContentInput = {
  content: string;
  kanbanId?: string;
  sourceType?: string;
  sourceId?: string;
  correlationId?: string;
};

export class SideloomClient {
  private baseUrl: string;
  private token: string;

  constructor(config: SideloomClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.token = config.token ?? "";
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (this.token) {
      h["Authorization"] = `Bearer ${this.token}`;
    }
    return h;
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api${path}`, {
      ...init,
      headers: { ...this.headers(), ...init.headers },
    });

    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as ApiErrorBody;
      throw new Error(
        body.error?.message ?? `HTTP ${res.status}: ${res.statusText}`,
      );
    }

    return (await res.json()) as T;
  }

  pair(input: PairDeviceRequest): Promise<PairDeviceResponse> {
    return this.request<PairDeviceResponse>("/devices/pair", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  listDevices(): Promise<Display[]> {
    return this.request<Display[]>("/devices");
  }

  listKanbans(): Promise<Kanban[]> {
    return this.request<Kanban[]>("/kanbans");
  }

  createKanban(input: CreateKanbanInput): Promise<Kanban> {
    return this.request<Kanban>("/kanbans", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  updateKanban(id: string, input: UpdateKanbanInput): Promise<Kanban> {
    return this.request<Kanban>(`/kanbans/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  pushKanban(
    kanbanId: string,
    input?: { correlationId?: string },
  ): Promise<{ deliveryId: string }> {
    return this.request<{ deliveryId: string }>(
      `/kanbans/${encodeURIComponent(kanbanId)}/push`,
      {
        method: "POST",
        body: JSON.stringify(input ?? {}),
      },
    );
  }

  pushContent(
    input: PushContentInput,
  ): Promise<{ deliveryId: string }> {
    return this.request<{ deliveryId: string }>("/push", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  getDeliveryStatus(
    pushRecordId: string,
  ): Promise<{ status: string; pushRecord?: Delivery }> {
    return this.request<{ status: string; pushRecord?: Delivery }>(
      `/push-records/${encodeURIComponent(pushRecordId)}`,
    );
  }
}

export function createClient(
  config?: Partial<SideloomClientConfig>,
): SideloomClient {
  return new SideloomClient({
    baseUrl:
      config?.baseUrl ??
      process.env.SIDELOOM_CORE_URL ??
      "http://localhost:3000",
    token: config?.token ?? process.env.SIDELOOM_TOKEN ?? "",
  });
}