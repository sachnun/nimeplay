import type { WatchProgress, WatchProgressStatus } from '@/shared/types/player'

const COMPLETED_PROGRESS_THRESHOLD = 0.85

export function progressKey(malId: number, episodeNumber: number): string {
  return `${malId}:${episodeNumber}`
}

export function getProgressRatio(progress: Pick<WatchProgress, 'currentTime' | 'duration'> | null): number {
  if (!progress?.duration || progress.duration <= 0) return 0
  return Math.min(progress.currentTime / progress.duration, 1)
}

export function statusFromRatio(ratio: number): WatchProgressStatus {
  if (ratio >= COMPLETED_PROGRESS_THRESHOLD) return 'completed'
  if (ratio > 0) return 'in_progress'
  return 'unstarted'
}

export function episodeOpacity(ratio: number): number {
  if (ratio <= 0) return 1
  return Math.max(0.5, 1 - ratio * 0.5)
}

export function selectLatestEpisodeProgress(items: WatchProgress[]): WatchProgress[] {
  const selected = new Map<number, WatchProgress>()
  for (const item of items) {
    if (!item.duration || item.duration <= 0) continue
    const current = selected.get(item.malId)
    if (
      !current ||
      item.episodeNumber > current.episodeNumber ||
      (item.episodeNumber === current.episodeNumber && item.updatedAt > current.updatedAt)
    ) {
      selected.set(item.malId, item)
    }
  }
  return [...selected.values()].toSorted((a, b) => b.updatedAt - a.updatedAt)
}
