'use server'

import { Option, Schema } from 'effect'
import type { AnimeCard, AnimeStatus, GenreAnimeCard, SearchResult } from '@/shared/types'
import type { AnimeSummary, PageData } from '@/shared/types/player'
import { RECOMMENDATION_HISTORY_LIMIT, type RecommendationHistoryItem } from '@/shared/recommendations'
import { listAnimePage } from '@/modules/catalog/pages'
import { getGenreAnimePage } from '@/modules/catalog/genres'
import { searchAnime as searchCatalog } from '@/modules/catalog/search'
import { animeSummaries } from '@/modules/read-model'
import { getRecommendations, normalizeHistory } from '@/modules/catalog/recommendations'

const MAX_SECONDS = 1e7
const MAX_SUMMARY_IDS = 100

const positiveInt = Schema.Finite.pipe(Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)))

const nonNegativeNumber = Schema.Finite.pipe(
  Schema.check(Schema.isGreaterThanOrEqualTo(0), Schema.isLessThanOrEqualTo(MAX_SECONDS)),
)

const positiveNumber = Schema.Finite.pipe(
  Schema.check(Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(MAX_SECONDS)),
)

const animePageSchema = Schema.Struct({
  status: Schema.Literals(['ONGOING', 'COMPLETED']),
  page: positiveInt,
})

const searchSchema = Schema.Struct({
  query: Schema.String,
  genreSlug: Schema.optional(Schema.String),
})

const genrePageSchema = Schema.Struct({
  slug: Schema.String,
  page: positiveInt,
})

const historyItem = Schema.Struct({
  malId: positiveInt,
  episodeNumber: positiveInt,
  currentTime: nonNegativeNumber,
  duration: positiveNumber,
  updatedAt: Schema.Finite.pipe(
    Schema.check(Schema.isGreaterThanOrEqualTo(1), Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER)),
  ),
})

const recommendationSchema = Schema.Struct({
  history: Schema.Array(historyItem),
  page: positiveInt,
})

const malIdList = Schema.Array(Schema.Unknown)

function decode<S extends Schema.ConstraintDecoder<unknown>>(schema: S, input: unknown): S['Type'] | null {
  return Option.getOrNull(Schema.decodeUnknownOption(schema)(input))
}

export async function fetchAnimePage(status: AnimeStatus, page: number): Promise<PageData<AnimeCard>> {
  const input = decode(animePageSchema, { status, page })
  if (!input) throw new Error('Invalid anime page request')
  const result = await listAnimePage(input.status, input.page)
  return { anime: result.anime, totalPages: result.totalPages }
}

export async function searchAnime(query: string, genreSlug?: string): Promise<SearchResult[]> {
  const input = decode(searchSchema, { query, genreSlug })
  if (!input) throw new Error('Invalid search request')
  const trimmed = input.query.trim()
  if (!trimmed) return []
  const slug = input.genreSlug?.trim().toLowerCase() || undefined
  return searchCatalog({ query: trimmed, genreSlug: slug })
}

export async function fetchGenrePage(slug: string, page: number): Promise<PageData<GenreAnimeCard>> {
  const input = decode(genrePageSchema, { slug, page })
  if (!input || !input.slug.trim()) throw new Error('Invalid genre page request')
  const result = await getGenreAnimePage(input.slug, input.page)
  if (!result) throw new Error('Genre not found')
  return { anime: result.anime, totalPages: result.totalPages }
}

export async function fetchRecommendations(
  history: RecommendationHistoryItem[],
  page: number,
): Promise<PageData<GenreAnimeCard>> {
  const input = decode(recommendationSchema, { history, page })
  if (!input) throw new Error('Invalid recommendation request')
  if (input.history.length > RECOMMENDATION_HISTORY_LIMIT) throw new Error('Too many history items')
  const result = await getRecommendations(normalizeHistory(input.history), input.page)
  return { anime: result.anime, totalPages: result.totalPages }
}

export async function fetchSummaries(malIds: number[]): Promise<AnimeSummary[]> {
  const raw = decode(malIdList, malIds)
  if (!raw) throw new Error('Invalid summary request')
  const ids = raw
    .filter((value): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0)
    .slice(0, MAX_SUMMARY_IDS)
  return ids.length > 0 ? animeSummaries(ids) : []
}
