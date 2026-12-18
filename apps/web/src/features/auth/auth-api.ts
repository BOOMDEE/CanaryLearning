import type { LocalBackupV2 } from '../data-export/backup';
import type { RecallAiDraft } from '../recall/model';

export interface AuthUser {
  id: string;
  githubId: string;
  login: string;
  displayName: string | null;
  avatarUrl: string | null;
  createdAt: string;
  isAdmin: boolean;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  user?: AuthUser;
}

export interface CloudSnapshotResponse {
  revision: number;
  snapshot: LocalBackupV2 | null;
  updatedAt: string | null;
}

export interface AdminOverviewResponse {
  statistics: {
    totalAccounts: number;
    syncedAccounts: number;
    currentSnapshotBytes: number;
  };
  accounts: Array<{
    githubId: string;
    login: string;
    displayName: string | null;
    avatarUrl: string | null;
    createdAt: string;
  }>;
  pagination: { limit: number; offset: number; total: number };
  contentAccess: false;
}

export interface RecallAiGenerationResponse {
  drafts: RecallAiDraft[];
  model: string;
  settings: RecallAiSettings;
}

export interface ClozeAiExerciseDraft {
  sentence: string;
  answer: string;
  evidence: string;
}

export interface ClozeAiGenerationResponse {
  exercises: ClozeAiExerciseDraft[];
  model: string;
  settings: RecallAiSettings;
}

export type RecallAiModel = '@cf/zai-org/glm-4.7-flash' | '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

export interface RecallAiSettings {
  model: RecallAiModel;
  temperature: number;
  outputTokens: number;
}

export interface RecallAiConfigResponse {
  defaults: RecallAiSettings;
  ranges: {
    temperature: { min: number; max: number; step: number };
    outputTokens: { min: number; max: number; step: number };
  };
  models: Array<{
    id: RecallAiModel;
    label: string;
    outputParameter: 'max_completion_tokens' | 'max_tokens';
    maxOutputTokens: number;
    pricingNotice: string;
  }>;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiRequestError(response.status, 'invalid_response', '服务器返回了无法读取的响应。');
  }

  if (!response.ok) {
    const error =
      typeof payload === 'object' && payload !== null
        ? (payload as Record<string, unknown>)
        : {};
    throw new ApiRequestError(
      response.status,
      typeof error.error === 'string' ? error.error : 'request_failed',
      typeof error.message === 'string' ? error.message : '请求未成功，请稍后重试。',
    );
  }
  return payload as T;
}

export async function getAuthSession(): Promise<AuthSessionResponse> {
  const response = await fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' });
  return parseResponse<AuthSessionResponse>(response);
}

export interface AuthAvailabilityResponse {
  available: boolean;
  voididAvailable: boolean;
  githubAvailable: boolean;
}

export async function getAuthAvailability(): Promise<AuthAvailabilityResponse> {
  const response = await fetch('/api/auth/status', { credentials: 'same-origin', cache: 'no-store' });
  return parseResponse<AuthAvailabilityResponse>(response);
}

export async function getAuthAvailabilityOrUnavailable(): Promise<AuthAvailabilityResponse> {
  try {
    const availability = await getAuthAvailability();
    return {
      available: availability.available === true,
      voididAvailable: availability.voididAvailable === true,
      githubAvailable: availability.githubAvailable === true,
    };
  } catch {
    return { available: false, voididAvailable: false, githubAvailable: false };
  }
}

export async function endSession(): Promise<void> {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!response.ok) {
    await parseResponse<unknown>(response);
  }
}

export async function getCloudSnapshot(expectedGithubId: string): Promise<CloudSnapshotResponse> {
  const response = await fetch('/api/cloud-data', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'X-Expected-GitHub-Id': expectedGithubId },
  });
  return parseResponse<CloudSnapshotResponse>(response);
}

export async function putCloudSnapshot(
  snapshot: LocalBackupV2,
  expectedRevision: number,
  expectedGithubId: string,
): Promise<{ revision: number; updatedAt: string }> {
  const response = await fetch('/api/cloud-data', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'If-Match': String(expectedRevision),
      'X-Expected-GitHub-Id': expectedGithubId,
    },
    body: JSON.stringify({ snapshot }),
  });
  return parseResponse<{ revision: number; updatedAt: string }>(response);
}

export async function getAdminOverview(
  limit: number,
  offset: number,
  expectedGithubId: string,
): Promise<AdminOverviewResponse> {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  const response = await fetch(`/api/admin/overview?${params}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'X-Expected-GitHub-Id': expectedGithubId },
  });
  return parseResponse<AdminOverviewResponse>(response);
}

export async function generateRecallAiDrafts(
  sourceText: string,
  expectedGithubId: string,
  settings: RecallAiSettings,
): Promise<RecallAiGenerationResponse> {
  const response = await fetch('/api/ai/recall-cards', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Expected-GitHub-Id': expectedGithubId,
    },
    body: JSON.stringify({ sourceText, settings }),
  });
  return parseResponse<RecallAiGenerationResponse>(response);
}

export async function generateClozeAiExercises(
  sourceText: string,
  expectedGithubId: string,
  settings: RecallAiSettings,
): Promise<ClozeAiGenerationResponse> {
  const response = await fetch('/api/ai/cloze', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Expected-GitHub-Id': expectedGithubId,
    },
    body: JSON.stringify({ sourceText, settings }),
  });
  return parseResponse<ClozeAiGenerationResponse>(response);
}

export async function getRecallAiConfig(expectedGithubId: string): Promise<RecallAiConfigResponse> {
  const response = await fetch('/api/ai/recall-config', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'X-Expected-GitHub-Id': expectedGithubId },
  });
  return parseResponse<RecallAiConfigResponse>(response);
}

export async function confirmOidcBinding(): Promise<void> {
  const response = await fetch('/api/auth/oidc-binding/confirm', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (!response.ok) await parseResponse<unknown>(response);
}
export async function cancelOidcBinding(): Promise<void> {
  const response = await fetch('/api/auth/oidc-binding/cancel', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (!response.ok) await parseResponse<unknown>(response);
}
