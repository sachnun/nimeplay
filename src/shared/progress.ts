import type { WatchProgress } from '@/shared/types/player'

export const PROGRESS_FLUSH_DELAY_MS = 4_000
export const PROGRESS_RETRY_DELAY_MS = 15_000
export const PROGRESS_PULL_MIN_INTERVAL_MS = 30_000
export const PROGRESS_SYNC_INTERVAL_MS = 300_000
export const PROGRESS_MAX_ITEMS = 500
export const PROGRESS_MAX_REMOVALS = 200
export const EPISODE_WATCH_HOLD_MS = 2_000

export type ProgressLoadResult =
  | { status: 'unchanged'; etag: string }
  | { status: 'data'; data: WatchProgress[]; etag: string }
