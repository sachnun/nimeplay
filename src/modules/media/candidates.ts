import { sourcePriority } from '@/shared/utils/mirror'
import { selectDefaultCandidate } from '@/modules/media/prepare'

export interface EpisodeCandidate {
  dataContent: string
  quality: string
  name: string
}

export function orderCandidates(
  candidates: EpisodeCandidate[],
  mirrors: Parameters<typeof selectDefaultCandidate>[0],
  preferredQuality: string,
): EpisodeCandidate[] {
  const requested = preferredQuality
    ? candidates
        .filter(candidate => candidate.quality === preferredQuality)
        .toSorted((a, b) => sourcePriority(a.name) - sourcePriority(b.name))
    : []
  if (requested.length > 0) return requested
  const best = selectDefaultCandidate(mirrors)
  const match = best && candidates.find(candidate => candidate.dataContent === best.dataContent)
  if (!match) return candidates
  return [match, ...candidates.filter(candidate => candidate.dataContent !== match.dataContent)]
}
