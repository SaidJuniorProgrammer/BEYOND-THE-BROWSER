import {
  CreateIncidentInput,
  IncidentMutationResponseDto,
  IncidentStatus,
  IncidentsSnapshotDto,
  LoginResponseDto,
  UpdateIncidentInput,
  UserProfile,
} from './contracts';

export type RemoteErrorKind =
  | 'TIMEOUT'
  | 'NETWORK_OR_SERVER_DOWN'
  | 'UNAUTHORIZED'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'SERVER_ERROR';

export class RemoteApiError extends Error {
  public readonly kind: RemoteErrorKind;
  public readonly statusCode?: number;

  constructor(kind: RemoteErrorKind, message: string, statusCode?: number) {
    super(message);
    this.name = 'RemoteApiError';
    this.kind = kind;
    this.statusCode = statusCode;
  }

  get isTransientConnectivityFailure(): boolean {
    return (
      this.kind === 'TIMEOUT' ||
      this.kind === 'NETWORK_OR_SERVER_DOWN' ||
      this.kind === 'SERVER_ERROR'
    );
  }
}

const DEFAULT_TIMEOUT_MS = Number(process.env.EXPO_PUBLIC_REQUEST_TIMEOUT_MS || 8000);

export function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:3000/api';
  }
  return trimmed;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  token?: string;
  body?: unknown;
  idempotencyKey?: string;
  timeoutMs?: number;
}

async function requestJson<T>(
  baseUrl: string,
  endpointPath: string,
  options: RequestOptions = {}
): Promise<T> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const url = `${cleanBase}${endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`}`;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.idempotencyKey) {
    headers['X-Idempotency-Key'] = options.idempotencyKey;
  }

  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new RemoteApiError(
          'SERVER_ERROR',
          `El servidor devolvió una respuesta con formato inválido (HTTP ${response.status}).`,
          response.status
        );
      }
    }

    if (!response.ok) {
      const serverMsg =
        typeof parsed.message === 'string'
          ? parsed.message
          : `Error remoto HTTP ${response.status}`;

      if (response.status === 401) {
        throw new RemoteApiError('UNAUTHORIZED', serverMsg, 401);
      }
      if (response.status === 400 || response.status === 422) {
        throw new RemoteApiError('VALIDATION', serverMsg, response.status);
      }
      if (response.status === 404) {
        throw new RemoteApiError('NOT_FOUND', serverMsg, 404);
      }
      throw new RemoteApiError('SERVER_ERROR', serverMsg, response.status);
    }

    return parsed as T;
  } catch (err: unknown) {
    if (err instanceof RemoteApiError) {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new RemoteApiError(
        'TIMEOUT',
        `Tiempo de espera agotado (${Math.round(timeoutMs / 1000)}s) al contactar al servidor.`
      );
    }
    throw new RemoteApiError(
      'NETWORK_OR_SERVER_DOWN',
      'No fue posible establecer comunicación con el servidor remoto.'
    );
  } finally {
    clearTimeout(timer);
  }
}

export const apiClient = {
  async probeHealth(baseUrl: string): Promise<{ ok: boolean; serverTimestamp?: string }> {
    try {
      const data = await requestJson<{ status: string; serverTimestamp: string }>(
        baseUrl,
        '/health',
        { timeoutMs: 3500 }
      );
      return { ok: data.status === 'ok', serverTimestamp: data.serverTimestamp };
    } catch {
      return { ok: false };
    }
  },

  async login(baseUrl: string, email: string, password: string): Promise<LoginResponseDto> {
    return requestJson<LoginResponseDto>(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email, password },
    });
  },

  async getCurrentUser(baseUrl: string, token: string): Promise<{ user: UserProfile }> {
    return requestJson<{ user: UserProfile }>(baseUrl, '/auth/me', {
      method: 'GET',
      token,
      timeoutMs: 5000,
    });
  },

  async logout(baseUrl: string, token: string): Promise<void> {
    await requestJson(baseUrl, '/auth/logout', {
      method: 'POST',
      token,
      timeoutMs: 4000,
    });
  },

  async fetchIncidentsSnapshot(baseUrl: string, token: string): Promise<IncidentsSnapshotDto> {
    return requestJson<IncidentsSnapshotDto>(baseUrl, '/incidents', {
      method: 'GET',
      token,
    });
  },

  async createIncident(
    baseUrl: string,
    token: string,
    payload: CreateIncidentInput & { id: string; assignedToName: string },
    idempotencyKey: string
  ): Promise<IncidentMutationResponseDto> {
    return requestJson<IncidentMutationResponseDto>(baseUrl, '/incidents', {
      method: 'POST',
      token,
      body: payload,
      idempotencyKey,
    });
  },

  async updateIncident(
    baseUrl: string,
    token: string,
    incidentId: string,
    payload: UpdateIncidentInput & { baseVersion: number },
    idempotencyKey: string
  ): Promise<IncidentMutationResponseDto> {
    return requestJson<IncidentMutationResponseDto>(baseUrl, `/incidents/${incidentId}`, {
      method: 'PATCH',
      token,
      body: payload,
      idempotencyKey,
    });
  },

  async addIncidentLog(
    baseUrl: string,
    token: string,
    incidentId: string,
    payload: { id: string; message: string; status?: IncidentStatus },
    idempotencyKey: string
  ): Promise<IncidentMutationResponseDto> {
    return requestJson<IncidentMutationResponseDto>(baseUrl, `/incidents/${incidentId}/logs`, {
      method: 'POST',
      token,
      body: payload,
      idempotencyKey,
    });
  },

  /**
   * RF11 / Prueba P06: Operación estrictamente remota que exige confirmación en vivo
   * del servidor central para emitir el sello criptográfico de auditoría.
   */
  async verifyIncidentStrict(
    baseUrl: string,
    token: string,
    incidentId: string
  ): Promise<IncidentMutationResponseDto> {
    return requestJson<IncidentMutationResponseDto>(baseUrl, `/incidents/${incidentId}/verify`, {
      method: 'POST',
      token,
      timeoutMs: 6000,
    });
  },
};
