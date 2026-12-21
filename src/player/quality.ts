import { DEFAULT_QUALITY, qualityRank } from '@/shared/utils/quality'
import type { EpisodeMeta } from '@/shared/types/player'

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
