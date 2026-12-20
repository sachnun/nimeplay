import type { WatchProgress } from '@/shared/types/player'

export const PROGRESS_PULL_MIN_INTERVAL_MS = 30_000
export const PROGRESS_SYNC_INTERVAL_MS = 60_000
export const PROGRESS_MAX_ITEMS = 500
export const PROGRESS_MAX_REMOVALS = 200
export const EPISODE_WATCH_HOLD_MS = 500

export type ProgressLoadResult =
  | { status: 'unchanged'; etag: string }
  | { status: 'data'; data: WatchProgress[]; etag: string }

export interface ProgressSeed {
  userId: string
  items: WatchProgress[]
  etag: string
  malId?: number
}
