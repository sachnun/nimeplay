import { Effect } from 'effect'
import { AniList, runAniList, type AniListMedia } from '@/modules/metadata/anilist'
import { decodeEntities, matchTitleOf, stripHtml, titleOf, titlesOf } from '@/modules/metadata/matching'
import { cleanSynopsis } from '@/modules/metadata/synopsis'
import type { MalAnime, MalAnimeRelation, MalCharacter, MalSearchEntry } from '@/modules/metadata/types'

const JST_OFFSET_SECONDS = 9 * 3600

const RELATION_PRIORITY: Record<MalAnimeRelation['relation'], number> = {
  prequel: 0,
  sequel: 1,
  related: 2,
  recommendation: 3,
}

export function catalogStatus(raw: string | null | undefined): 'ONGOING' | 'COMPLETED' | 'UPCOMING' | null {
  if (!raw) return null
  if (raw === 'FINISHED' || raw === 'CANCELLED') return 'COMPLETED'
  if (raw === 'NOT_YET_RELEASED') return 'UPCOMING'
  if (raw === 'RELEASING' || raw === 'HIATUS') return 'ONGOING'
  return null
}

function seasonYear(media: Pick<AniListMedia, 'seasonYear' | 'startDate'>): number | null {
  return media.seasonYear ?? media.startDate?.year ?? null
}

function airDay(airingAt: number | null | undefined): number | null {
  if (!airingAt) return null
  const weekday = new Date((airingAt + JST_OFFSET_SECONDS) * 1000).getUTCDay()
  return (weekday + 6) % 7
}

export function searchMalAnimeEntriesEffect(query: string): Effect.Effect<MalSearchEntry[], never, AniList> {
  const cleaned = query
    .replace(/[!?:,.'"“”‘’]/g, ' ')
    .replace(/\s+sub\s+indo.*/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return Effect.succeed([])
  return Effect.gen(function* () {
  const api = yield* AniList
  const media = yield* api.search(cleaned)
  const entries = new Map<number, MalSearchEntry>()
  for (const item of media) {
    if (item.idMal == null) continue
    if (!entries.has(item.idMal)) {
      entries.set(item.idMal, {
        id: item.idMal,
        anilistId: item.id,
        title: matchTitleOf(item.title),
        titles: [
          ...new Set(
            [...titlesOf(item.title), ...(item.synonyms ?? [])]
              .map(value => decodeEntities(value).trim())
              .filter(Boolean),
          ),
        ],
        format: item.format ?? null,
        status: item.status ?? null,
        poster: item.coverImage?.extraLarge ?? item.coverImage?.large ?? null,
        score: item.averageScore != null ? Math.round(item.averageScore) / 10 : null,
        popularity: item.popularity ?? null,
        season: item.season ? item.season.toLowerCase() : null,
        year: seasonYear(item),
        genres: item.genres ?? [],
      })
    }
  }
  return [...entries.values()]
  })
}

function mediaByTitle(malId: number, title: string | undefined): Effect.Effect<AniListMedia | null, never, AniList> {
  return Effect.gen(function* () {
    if (!title) return null
    const matches = yield* searchMalAnimeEntriesEffect(title)
    const candidate = matches.find(entry => entry.id === malId)
    if (!candidate?.anilistId) return null
    const api = yield* AniList
    return yield* api.mediaById(candidate.anilistId)
  })
}

const PLACEHOLDER_IMAGE = /(?:^|\/)(?:default|no[-_]?image|not[-_]?available|placeholder)(?:\.[a-z0-9]+)?(?:\?.*)?$/i

function imageUrl(value: string | null | undefined): string | null {
  if (!value || PLACEHOLDER_IMAGE.test(value)) return null
  return value
}

function parseCharacters(media: AniListMedia): MalCharacter[] {
  const edges = media.characters?.edges ?? []
  return edges
    .slice(0, 25)
    .map((edge): MalCharacter => {
      const voiceActor = edge.voiceActors?.[0]
      const vaUrl = imageUrl(voiceActor?.image?.large)
      return {
        name: edge.node?.name?.full ?? '',
        imageUrl: imageUrl(edge.node?.image?.large) ?? '',
        role: edge.role === 'MAIN' ? 'Main' : 'Supporting',
        voiceActor: voiceActor?.name?.full && vaUrl ? { name: voiceActor.name.full, imageUrl: vaUrl } : undefined,
      }
    })
    .filter(character => character.name)
}

export function parseRelations(media: Pick<AniListMedia, 'relations' | 'recommendations'>): MalAnimeRelation[] {
  const byMalId = new Map<number, MalAnimeRelation>()
  const add = (malId: number | null | undefined, relation: MalAnimeRelation['relation']) => {
    if (!malId) return
    const current = byMalId.get(malId)
    if (!current || RELATION_PRIORITY[relation] < RELATION_PRIORITY[current.relation]) {
      byMalId.set(malId, { malId, relation })
    }
  }
  for (const edge of media.relations?.edges ?? []) {
    const node = edge.node
    if (!node?.idMal || node.type !== 'ANIME') continue
    const relation: MalAnimeRelation['relation'] =
      edge.relationType === 'PREQUEL' ? 'prequel' : edge.relationType === 'SEQUEL' ? 'sequel' : 'related'
    add(node.idMal, relation)
  }
  for (const item of media.recommendations?.nodes ?? []) {
    const target = item.mediaRecommendation
    if (!target?.idMal || target.type !== 'ANIME') continue
    add(target.idMal, 'recommendation')
  }
  return [...byMalId.values()].toSorted((a, b) => RELATION_PRIORITY[a.relation] - RELATION_PRIORITY[b.relation])
}

export function fetchMalAnimeEffect(
  malId: number,
  fallbackTitle?: string,
): Effect.Effect<MalAnime | null, never, AniList> {
  return Effect.gen(function* () {
  const api = yield* AniList
  const media = (yield* api.media(malId)) ?? (yield* mediaByTitle(malId, fallbackTitle))
  if (!media) return null

  const trailer = media.trailer && media.trailer.site === 'youtube' ? (media.trailer.id ?? null) : null

  return {
    malId,
    title: titleOf(media.title),
    titles: titlesOf(media.title),
    type: media.format ?? null,
    poster: imageUrl(media.coverImage?.extraLarge) ?? imageUrl(media.coverImage?.large),
    synopsis: cleanSynopsis(decodeEntities(stripHtml(media.description ?? ''))),
    score: media.averageScore != null ? Math.round(media.averageScore) / 10 : null,
    rank: media.rankings?.find(entry => entry.type === 'RATED')?.rank ?? null,
    popularity: media.popularity ?? null,
    status: catalogStatus(media.status),
    season: media.season ? media.season.toLowerCase() : null,
    year: seasonYear(media),
    trailerId: trailer,
    studio: media.studios?.nodes?.map(studio => studio.name).join(', ') || null,
    episodeTotal: media.episodes ?? null,
    day: airDay(media.nextAiringEpisode?.airingAt),
    genres: media.genres ?? [],
    characters: parseCharacters(media),
    relations: parseRelations(media),
  }
  })
}

export function fetchMalAnime(malId: number, fallbackTitle?: string): Promise<MalAnime | null> {
  return runAniList(fetchMalAnimeEffect(malId, fallbackTitle))
}
