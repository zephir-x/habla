import { getDictionary } from '../i18n/translations';
import type {
  AuthActionResponse,
  AuthMeResponse,
  DeleteTopicsBySourceResponse,
  DrillEvaluateResponse,
  DrillFinishRequest,
  DrillSessionSummaryDto,
  DrillStartRequest,
  DrillStartResponse,
  LanguageCheckRequest,
  LanguageCheckResponse,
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
  UiLang,
  WeakSpotDto,
} from '../types/api';

// Typed fetch wrapper for Habla backend API with cookie auth and localized user-facing error mapping.
class ApiError extends Error {
  public readonly status: number;
  public readonly rawMessage: string;

  constructor(status: number, rawMessage: string) {
    super(rawMessage);
    this.name = 'ApiError';
    this.status = status;
    this.rawMessage = rawMessage;
  }
}

export function getFriendlyErrorMessage(error: unknown, lang: UiLang = 'pl'): string {
  const errText = getDictionary(lang).errors;

  if (error instanceof ApiError) {
    const lower = error.rawMessage.toLowerCase();

    if (error.status === 429) {
      if (lower.includes('ai service') || lower.includes('speech synthesis')) {
        return errText.aiRateLimit;
      }
      if (lower.includes('tts') || lower.includes('daily') || lower.includes('quota')) {
        return errText.demoQuotaExceeded;
      }
      return errText.burstLimit;
    }

    if (error.status === 401) {
      if (lower.includes('password')) {
        return errText.wrongPassword;
      }
      return errText.ownerRequired;
    }

    if (error.status === 403) {
      return errText.forbidden;
    }

    if (error.status === 404) {
      return errText.notFound;
    }

    if (error.status === 503) {
      if (lower.includes('owner authentication')) {
        return errText.ownerNotConfigured;
      }
      return errText.upstreamOverloaded;
    }

    if (error.status === 400 && error.rawMessage) {
      return error.rawMessage;
    }

    return errText.genericServer;
  }

  if (error instanceof DOMException && error.name === 'AbortError') {
    return errText.upstreamOverloaded;
  }

  if (error instanceof TypeError) {
    return errText.noConnection;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return errText.unexpected;
}

async function requestJson<T>(url: string, init?: RequestInit, timeoutMs = 45000): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new TypeError('Offline');
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'include',
      ...init,
      signal: init?.signal ?? controller.signal,
    });
  } finally {
    window.clearTimeout(timeoutId);
  }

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

  getTopics(lang: UiLang = 'pl'): Promise<TopicDto[]> {
    const query = lang === 'en' ? '?lang=en' : '';
    return requestJson<TopicDto[]>(`/api/topics${query}`);
  },

  importTopicPdf(file: File): Promise<PdfImportAcceptedResponse> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return requestJson<PdfImportAcceptedResponse>(
      '/api/topics/import',
      {
        method: 'POST',
        body: formData,
      },
      120000,
    );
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

  checkLanguage(payload: LanguageCheckRequest): Promise<LanguageCheckResponse> {
    return requestJson<LanguageCheckResponse>('/api/language/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },
};
