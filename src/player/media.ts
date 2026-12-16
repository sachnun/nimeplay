import { DEFAULT_QUALITY, qualityRank } from '@/shared/utils/quality'
import type { EpisodeMeta } from '@/shared/types/player'

export function hasFiniteDuration(video: HTMLVideoElement | null | undefined) {
  return Boolean(video?.duration && Number.isFinite(video.duration))
}

function sortQualities(qualities: string[]): string[] {
  return [...new Set(qualities)].toSorted((a, b) => qualityRank(a) - qualityRank(b))
}

export function buildFallbackOrder(qualities: string[], startQuality: string): string[] {
  const sorted = sortQualities(qualities)
  const startIdx = sorted.indexOf(startQuality)
  return startIdx > 0 ? [...sorted.slice(startIdx), ...sorted.slice(0, startIdx)] : sorted
}

export function findDefaultQuality(episode: Pick<EpisodeMeta, 'qualities'>): string | null {
  return buildFallbackOrder(episode.qualities, DEFAULT_QUALITY)[0] ?? null
}

export function listQualityLevels(qualities: string[]): string[] {
  return sortQualities(qualities)
}

export function bufferedEndAt(video: HTMLVideoElement): number {
  const ranges = video.buffered
  const time = video.currentTime
  let end = 0
  for (let i = 0; i < ranges.length; i++) {
    if (ranges.start(i) > time) break
    end = ranges.end(i)
  }
  return Math.max(end, time)
}

export function formatTime(s: number): string {
  if (!Number.isFinite(s) || s < 0) return '0:00'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = Math.floor(s % 60)
  const ms = String(m).padStart(h > 0 ? 2 : 1, '0')
  const ss = String(sec).padStart(2, '0')
  if (h === 0) return `${m}:${ss}`
  return `${h}:${ms}:${ss}`
}
