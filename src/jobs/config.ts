import { envPositiveInt } from '@/server/config'

export const JOB_BATCH = 64
export const JOB_CONCURRENCY = envPositiveInt('JOB_CONCURRENCY', 8)
export const JOB_STALE_MS = 15 * 60 * 1000
export const JOB_DONE_TTL_MS = 24 * 60 * 60 * 1000
export const JOB_DEAD_TTL_MS = 14 * 24 * 60 * 60 * 1000

export const JOB_RETRY_BASE_S = 30
export const JOB_RETRY_CAP_S = 1800
export const JOB_RETRY_JITTER_S = 15
export const JOB_RETRY_COOLDOWN_S = 6 * 60 * 60
export const JOB_PERMANENT_COOLDOWN_S = 7 * 24 * 60 * 60

export const ALERT_COOLDOWN_MS = 30 * 60 * 1000
export const SYNC_STALE_MS = 4 * 60 * 1000
export const RELATIONS_BACKFILL_CONCURRENCY = 30
