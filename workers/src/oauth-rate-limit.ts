/// <reference types="@cloudflare/workers-types" />

const encoder = new TextEncoder();

export const OAUTH_START_RATE_LIMIT = 10;
export const OAUTH_START_WINDOW_SECONDS = 10 * 60;
export const OAUTH_START_WINDOW_MS = OAUTH_START_WINDOW_SECONDS * 1000;

export function normalizeClientIp(value: string | null): string | null {
  if (!value || value.length > 64 || value !== value.trim()) return null;

  const ipv4Parts = value.split('.');
  if (ipv4Parts.length === 4) {
    const octets = ipv4Parts.map((part) => (/^(0|[1-9]\d{0,2})$/u.test(part) ? Number(part) : -1));
    if (octets.every((octet) => octet >= 0 && octet <= 255)) return octets.join('.');
    return null;
  }

  if (!value.includes(':')) return null;
  try {
    const hostname = new URL(`http://[${value}]/`).hostname;
    return hostname.startsWith('[') && hostname.endsWith(']')
      ? hostname.slice(1, -1).toLowerCase()
      : null;
  } catch {
    return null;
  }
}

export async function createOAuthRateLimitKeyHash(clientIp: string, clientSecret: string): Promise<string> {
  const secretKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(clientSecret),
    'HKDF',
    false,
    ['deriveKey'],
  );
  const hmacKey = await crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: encoder.encode('CanaryLearning/OAuthStartRateLimit'),
      info: encoder.encode('client-ip-pseudonym/v1'),
    },
    secretKey,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign'],
  );
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', hmacKey, encoder.encode(clientIp)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function insertOAuthStateWithinLimit(
  database: D1Database,
  state: {
    stateHash: string;
    rateLimitKeyHash: string;
    createdAt: string;
    expiresAt: string;
  },
): Promise<boolean> {
  const windowStart = new Date(Date.parse(state.createdAt) - OAUTH_START_WINDOW_MS).toISOString();
  const inserted = await database
    .prepare(
      `INSERT INTO oauth_states (state_hash, rate_limit_key_hash, created_at, expires_at)
       SELECT ?, ?, ?, ?
       WHERE (
         SELECT COUNT(*)
         FROM oauth_states
         WHERE rate_limit_key_hash = ?
           AND created_at > ?
           AND created_at <= ?
       ) < ?
       RETURNING state_hash`,
    )
    .bind(
      state.stateHash,
      state.rateLimitKeyHash,
      state.createdAt,
      state.expiresAt,
      state.rateLimitKeyHash,
      windowStart,
      state.createdAt,
      OAUTH_START_RATE_LIMIT,
    )
    .first<{ state_hash: string }>();

  return inserted !== null;
}

export async function consumeOAuthState(
  database: D1Database,
  stateHash: string,
  now: string,
): Promise<boolean> {
  const consumed = await database
    .prepare(
      `UPDATE oauth_states
       SET consumed_at = ?
       WHERE state_hash = ? AND expires_at > ? AND consumed_at IS NULL
       RETURNING state_hash`,
    )
    .bind(now, stateHash, now)
    .first<{ state_hash: string }>();

  return consumed !== null;
}
