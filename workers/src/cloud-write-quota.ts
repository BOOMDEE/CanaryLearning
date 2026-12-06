/// <reference types="@cloudflare/workers-types" />

export const CLOUD_WRITE_BURST_LIMIT = 30;
export const CLOUD_WRITE_BURST_WINDOW_MS = 10 * 60 * 1000;
export const CLOUD_WRITE_DAILY_LIMIT = 120;
export const CLOUD_WRITE_DAY_MS = 24 * 60 * 60 * 1000;

interface CloudWriteQuotaRow {
  burst_window_started_at: number;
  burst_write_count: number;
  daily_window_started_at: number;
  daily_write_count: number;
}

export type CloudWriteQuotaResult =
  | { allowed: true }
  | { allowed: false; reason: 'burst' | 'daily' | 'both' | 'concurrent'; retryAfterSeconds: number };

/**
 * Consume one write only when both per-account windows have capacity.
 * The insert/update and both counters are one SQLite statement, so concurrent
 * Worker requests cannot pass a read-then-write check independently.
 */
export async function consumeCloudWriteQuota(
  database: D1Database,
  userId: string,
  nowMs = Date.now(),
): Promise<CloudWriteQuotaResult> {
  if (!userId || !Number.isSafeInteger(nowMs) || nowMs < 0) {
    throw new Error('invalid-cloud-write-quota-input');
  }

  const dailyWindowStartedAt = Math.floor(nowMs / CLOUD_WRITE_DAY_MS) * CLOUD_WRITE_DAY_MS;
  const admitted = await database
    .prepare(
      `INSERT INTO cloud_data_write_quota (
         user_id, burst_window_started_at, burst_write_count,
         daily_window_started_at, daily_write_count
       ) VALUES (?, ?, 1, ?, 1)
       ON CONFLICT(user_id) DO UPDATE SET
         burst_window_started_at = CASE
           WHEN cloud_data_write_quota.burst_window_started_at + ${CLOUD_WRITE_BURST_WINDOW_MS}
             <= excluded.burst_window_started_at
           THEN excluded.burst_window_started_at
           ELSE cloud_data_write_quota.burst_window_started_at
         END,
         burst_write_count = CASE
           WHEN cloud_data_write_quota.burst_window_started_at + ${CLOUD_WRITE_BURST_WINDOW_MS}
             <= excluded.burst_window_started_at
           THEN 1
           ELSE cloud_data_write_quota.burst_write_count + 1
         END,
         daily_window_started_at = CASE
           WHEN cloud_data_write_quota.daily_window_started_at < excluded.daily_window_started_at
           THEN excluded.daily_window_started_at
           ELSE cloud_data_write_quota.daily_window_started_at
         END,
         daily_write_count = CASE
           WHEN cloud_data_write_quota.daily_window_started_at < excluded.daily_window_started_at
           THEN 1
           ELSE cloud_data_write_quota.daily_write_count + 1
         END
       WHERE (
         cloud_data_write_quota.burst_window_started_at + ${CLOUD_WRITE_BURST_WINDOW_MS}
           <= excluded.burst_window_started_at
         OR cloud_data_write_quota.burst_write_count < ?
       )
         AND (
           cloud_data_write_quota.daily_window_started_at < excluded.daily_window_started_at
           OR cloud_data_write_quota.daily_write_count < ?
         )
       RETURNING burst_window_started_at, burst_write_count,
                 daily_window_started_at, daily_write_count`,
    )
    .bind(userId, nowMs, dailyWindowStartedAt, CLOUD_WRITE_BURST_LIMIT, CLOUD_WRITE_DAILY_LIMIT)
    .first<CloudWriteQuotaRow>();

  if (admitted) return { allowed: true };

  const current = await database
    .prepare(
      `SELECT burst_window_started_at, burst_write_count,
              daily_window_started_at, daily_write_count
       FROM cloud_data_write_quota
       WHERE user_id = ?`,
    )
    .bind(userId)
    .first<CloudWriteQuotaRow>();
  if (!current) throw new Error('cloud-write-quota-state-missing');

  const blockedByBurst =
    current.burst_write_count >= CLOUD_WRITE_BURST_LIMIT &&
    current.burst_window_started_at + CLOUD_WRITE_BURST_WINDOW_MS > nowMs;
  const blockedByDaily =
    current.daily_window_started_at === dailyWindowStartedAt &&
    current.daily_write_count >= CLOUD_WRITE_DAILY_LIMIT;
  const resetTimes: number[] = [];
  if (blockedByBurst) resetTimes.push(current.burst_window_started_at + CLOUD_WRITE_BURST_WINDOW_MS);
  if (blockedByDaily) resetTimes.push(dailyWindowStartedAt + CLOUD_WRITE_DAY_MS);

  // A concurrent rollover can make the diagnostic read observe a newer row.
  // In that edge case, reject briefly rather than guessing that capacity exists.
  if (resetTimes.length === 0) {
    return { allowed: false, reason: 'concurrent', retryAfterSeconds: 1 };
  }

  const retryAfterSeconds = Math.max(1, Math.ceil((Math.max(...resetTimes) - nowMs) / 1000));
  const reason = blockedByBurst && blockedByDaily ? 'both' : blockedByDaily ? 'daily' : 'burst';
  return { allowed: false, reason, retryAfterSeconds };
}
