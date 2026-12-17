import type { AnimeStatus, WatchProgress } from '@/shared/types/player'
import { statusFromRatio } from '@/shared/storage'

export interface ResumeOptions {
  status?: AnimeStatus
  latestEpisode?: number
}

export interface ResumeTarget {
  episodeNumber: number
  label: string
  progressPct: number
  replay: boolean
}

function latestAvailableEpisode(progress: WatchProgress, options: ResumeOptions): number | undefined {
  if (options.latestEpisode !== undefined && Number.isFinite(options.latestEpisode) && options.latestEpisode > 0) {
    return options.latestEpisode
  }
  if (progress.latestEpisode !== undefined && Number.isFinite(progress.latestEpisode) && progress.latestEpisode > 0) {
    return progress.latestEpisode
  }
  return undefined
}

export function resumeTarget(progress: WatchProgress, options: ResumeOptions = {}): ResumeTarget {
  const ratio = progress.duration > 0 ? Math.min(progress.currentTime / progress.duration, 1) : 0
  if (statusFromRatio(ratio) === 'completed') {
    const nextEpisode = progress.episodeNumber + 1
    const latestEpisode = latestAvailableEpisode(progress, options)
    if (latestEpisode !== undefined && nextEpisode <= latestEpisode) {
      return {
        episodeNumber: nextEpisode,
        label: `Lanjutkan EP ${nextEpisode}`,
        progressPct: 0,
        replay: false,
      }
    }
    if ((options.status ?? 'ONGOING') === 'COMPLETED') {
      return {
        episodeNumber: progress.episodeNumber,
        label: `Tonton ulang EP ${progress.episodeNumber}`,
        progressPct: 0,
        replay: true,
      }
    }
    return {
      episodeNumber: progress.episodeNumber,
      label: `Lanjutkan EP ${progress.episodeNumber}`,
      progressPct: 100,
      replay: false,
    }
  }
  return {
    episodeNumber: progress.episodeNumber,
    label: `Lanjutkan EP ${progress.episodeNumber}`,
    progressPct: ratio * 100,
    replay: false,
  }
}
