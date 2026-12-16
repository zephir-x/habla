import type {
  AuthActionResponse,
  AuthMeResponse,
  DeleteTopicsBySourceResponse,
  DrillEvaluateResponse,
  DrillFinishRequest,
  DrillSessionSummaryDto,
  DrillStartRequest,
  DrillStartResponse,
  PdfImportAcceptedResponse,
  PdfImportJobStatusDto,
  RoleplayFinishRequest,
  RoleplayStartRequest,
  RoleplayStartResponse,
  RoleplaySummaryDto,
  RoleplayTurnResponse,
  TopicDto,
  TtsReplayRequest,
  TtsReplayResponse,
  WeakSpotDto,
} from '../types/api';

// Typed fetch wrapper for Habla backend API with cookie auth and Polish user-facing error mapping.
export class ApiError extends Error {
  public readonly status: number;
  public readonly rawMessage: string;

  constructor(status: number, rawMessage: string) {
    super(rawMessage);
    this.name = 'ApiError';
    this.status = status;
    this.rawMessage = rawMessage;
  }
}

export function getFriendlyErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const lower = error.rawMessage.toLowerCase();

    if (error.status === 429) {
      if (lower.includes('ai service') || lower.includes('speech synthesis')) {
        return 'Usługa AI osiągnęła chwilowy limit zapytań. Odczekaj kilkanaście sekund i spróbuj ponownie.';
      }
      if (lower.includes('tts') || lower.includes('daily') || lower.includes('quota')) {
        return 'Dzienny limit trybu Demo (lub limit syntezy mowy) został wyczerpany. Wróć po północy UTC lub odblokuj Tryb Właściciela.';
      }
      return 'Zbyt wiele zapytań w krótkim czasie (limit 4/min). Odczekaj kilkanaście sekund i spróbuj ponownie.';
    }

    if (error.status === 401) {
      if (lower.includes('password')) {
        return 'Nieprawidłowe hasło właściciela.';
      }
      return 'Wymagane jest zalogowanie do Trybu Właściciela.';
    }

    if (error.status === 403) {
      return 'Brak uprawnień do wykonania tej operacji.';
    }

    if (error.status === 404) {
      return 'Nie znaleziono żądanego zasobu lub sesji.';
    }

    if (error.status === 503) {
      if (lower.includes('owner authentication')) {
        return 'Hasło właściciela nie jest skonfigurowane na serwerze.';
      }
      return 'Usługa zewnętrzna jest chwilowo przeciążona. Spróbuj ponownie za moment.';
    }

    if (error.status === 400 && error.rawMessage) {
      return error.rawMessage;
    }

    return 'Wystąpił błąd podczas komunikacji z serwerem. Spróbuj ponownie.';
  }

  if (error instanceof TypeError) {
    return 'Brak połączenia z serwerem aplikacji. Sprawdź, czy backend jest uruchomiony.';
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Wystąpił nieoczekiwany błąd.';
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    ...init,
  });

  if (!response.ok) {
    let rawMessage = response.statusText;
    try {
      const payload = (await response.json()) as { error?: string; message?: string };
      rawMessage = payload.error ?? payload.message ?? rawMessage;
    } catch {
      // Non-JSON error body fallback.
    }
    throw new ApiError(response.status, rawMessage);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const api = {
  getAuthMe(): Promise<AuthMeResponse> {
    return requestJson<AuthMeResponse>('/api/auth/me');
  },

  loginOwner(password: string): Promise<AuthActionResponse> {
    return requestJson<AuthActionResponse>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
  },

  logoutOwner(): Promise<AuthActionResponse> {
    return requestJson<AuthActionResponse>('/api/auth/logout', {
      method: 'POST',
    });
  },

  getTopics(): Promise<TopicDto[]> {
    return requestJson<TopicDto[]>('/api/topics');
  },

  importTopicPdf(file: File): Promise<PdfImportAcceptedResponse> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return requestJson<PdfImportAcceptedResponse>('/api/topics/import', {
      method: 'POST',
      body: formData,
    });
  },

  getImportJobStatus(jobId: string): Promise<PdfImportJobStatusDto> {
    return requestJson<PdfImportJobStatusDto>(`/api/topics/import/${encodeURIComponent(jobId)}`);
  },

  deleteTopic(id: number): Promise<void> {
    return requestJson<void>(`/api/topics/${id}`, {
      method: 'DELETE',
    });
  },

  deleteTopicsBySource(sourceName: string): Promise<DeleteTopicsBySourceResponse> {
    return requestJson<DeleteTopicsBySourceResponse>(
      `/api/topics/by-source?sourceName=${encodeURIComponent(sourceName)}`,
      {
        method: 'DELETE',
      },
    );
  },

  startRoleplay(payload: RoleplayStartRequest): Promise<RoleplayStartResponse> {
    return requestJson<RoleplayStartResponse>('/api/roleplay/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  sendRoleplayTurn(formData: FormData): Promise<RoleplayTurnResponse> {
    return requestJson<RoleplayTurnResponse>('/api/roleplay/turn', {
      method: 'POST',
      body: formData,
    });
  },

  finishRoleplay(payload: RoleplayFinishRequest): Promise<RoleplaySummaryDto> {
    return requestJson<RoleplaySummaryDto>('/api/roleplay/finish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  startDrill(payload: DrillStartRequest): Promise<DrillStartResponse> {
    return requestJson<DrillStartResponse>('/api/drill/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  evaluateDrill(formData: FormData): Promise<DrillEvaluateResponse> {
    return requestJson<DrillEvaluateResponse>('/api/drill/evaluate', {
      method: 'POST',
      body: formData,
    });
  },

  finishDrill(payload: DrillFinishRequest): Promise<DrillSessionSummaryDto> {
    return requestJson<DrillSessionSummaryDto>('/api/drill/finish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  getWeakSpots(): Promise<WeakSpotDto[]> {
    return requestJson<WeakSpotDto[]>('/api/weakspots');
  },

  toggleWeakSpotMaster(id: number, mastered?: boolean): Promise<WeakSpotDto> {
    return requestJson<WeakSpotDto>(`/api/weakspots/${id}/master`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mastered === undefined ? {} : { mastered }),
    });
  },

  replayTts(payload: TtsReplayRequest): Promise<TtsReplayResponse> {
    return requestJson<TtsReplayResponse>('/api/tts/replay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
};
