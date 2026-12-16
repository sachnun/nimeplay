const QUALITY_ORDER = ['1080p', '720p', '480p', '360p']

export const DEFAULT_QUALITY = '720p'

export function qualityRank(quality: string): number {
  const index = QUALITY_ORDER.indexOf(quality)
  return index === -1 ? 99 : index
}
