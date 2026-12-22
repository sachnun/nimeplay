import { Effect, Result } from 'effect'
import { and, eq } from 'drizzle-orm'
import { animeSources, episodes } from '@/server/db/schema'
import { db } from '@/server/db/client'
import type { NetError } from '@/server/net/rate'
import { sourcePriority } from '@/shared/utils/mirror'
import { qualityRank } from '@/shared/utils/quality'
import { loadScrapedEpisode } from '@/modules/episodes/scraped'
import { sourceRank } from '@/modules/sources/registry'
import { runApp } from '@/server/runtime'

const DEFAULT_CANDIDATE_LIMIT = 4

export interface VideoEpisodeRef {
  id: number
  slug: string
  source: string
}

export interface VideoCandidate {
  dataContent: string
  quality: string
  name: string
  episodeId: number
  episodeSlug: string
  source: string
}

export function candidateLimit(): number {
  const raw = Number(process.env.INGEST_CANDIDATE_LIMIT)
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_CANDIDATE_LIMIT
}

export async function resolveVideoEpisodes(animeId: number, episodeNumber: number): Promise<VideoEpisodeRef[]> {
  const rows = await db()
    .select({
      id: episodes.id,
      slug: episodes.slug,
      source: animeSources.source,
    })
    .from(episodes)
    .innerJoin(animeSources, eq(animeSources.id, episodes.sourceId))
    .where(and(eq(animeSources.animeId, animeId), eq(episodes.number, episodeNumber)))
  return rows.toSorted((a, b) => sourceRank(a.source) - sourceRank(b.source) || a.id - b.id)
}

function orderCandidates(candidates: VideoCandidate[], episodeOrder: Map<number, number>): VideoCandidate[] {
  return candidates.toSorted(
    (a, b) =>
      qualityRank(a.quality) - qualityRank(b.quality) ||
      sourcePriority(a.name) - sourcePriority(b.name) ||
      (episodeOrder.get(a.episodeId) ?? 0) - (episodeOrder.get(b.episodeId) ?? 0),
  )
}

export interface CollectedVideoCandidates {
  candidates: VideoCandidate[]
  scrapeError: NetError | null
  episodeCount: number
  scrapedCount: number
  mirrorCount: number
  sourceCount: number
}

export async function collectVideoCandidates(
  episodeRefs: VideoEpisodeRef[],
  limit = candidateLimit(),
): Promise<CollectedVideoCandidates> {
  if (episodeRefs.length === 0) {
    return { candidates: [], scrapeError: null, episodeCount: 0, scrapedCount: 0, mirrorCount: 0, sourceCount: 0 }
  }
  const episodeOrder = new Map(episodeRefs.map((episodeRef, index) => [episodeRef.id, index]))
  const scraped = await runApp(
    Effect.forEach(
      episodeRefs,
      episodeRef => loadScrapedEpisode(episodeRef.slug).pipe(Effect.result),
      { concurrency: 3 },
    ),
  )
  const seen = new Set<string>()
  const candidates: VideoCandidate[] = []
  let scrapeError: NetError | null = null
  let scrapedCount = 0
  let mirrorCount = 0
  let sourceCount = 0
  scraped.forEach((result, index) => {
    const episodeRef = episodeRefs[index]
    if (!episodeRef) return
    if (Result.isFailure(result)) {
      scrapeError ??= result.failure
      return
    }
    const entry = result.success
    if (!entry) return
    scrapedCount += 1
    mirrorCount += entry.mirrors.length
    for (const mirror of entry.mirrors) {
      for (const source of mirror.sources) {
        sourceCount += 1
        const key = `${episodeRef.id}:${source.name}:${source.dataContent}`
        if (seen.has(key)) continue
        seen.add(key)
        candidates.push({
          dataContent: source.dataContent,
          quality: mirror.quality,
          name: source.name,
          episodeId: episodeRef.id,
          episodeSlug: episodeRef.slug,
          source: episodeRef.source,
        })
      }
    }
  })
  return {
    candidates: orderCandidates(candidates, episodeOrder).slice(0, limit),
    scrapeError,
    episodeCount: episodeRefs.length,
    scrapedCount,
    mirrorCount,
    sourceCount,
  }
}
