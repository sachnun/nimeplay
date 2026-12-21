'use server'

import { Schema } from 'effect'
import type { AnimeCard, AnimeStatus, GenreAnimeCard, SearchResult } from '@/shared/types'
import type { AnimeSummary, PageData } from '@/shared/types/player'
import { RECOMMENDATION_HISTORY_LIMIT, type RecommendationHistoryItem } from '@/shared/recommendations'
import { listAnimePage } from '@/modules/catalog/pages'
import { getGenreAnimePage } from '@/modules/catalog/genres'
import { searchAnime as searchCatalog } from '@/modules/catalog/search'
import { readAnimeSummaries } from '@/modules/read-model'
import { getRecommendations, normalizeHistory } from '@/modules/catalog/recommendations'
import { decodeInput } from '@/server/validation/decode'
import { nonNegativeNumber, positiveInt, positiveNumber } from '@/server/validation/numbers'

const MAX_SUMMARY_IDS = 100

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

export async function fetchAnimePage(status: AnimeStatus, page: number): Promise<PageData<AnimeCard>> {
  const input = decodeInput(animePageSchema, { status, page })
  if (!input) throw new Error('Invalid anime page request')
  const result = await listAnimePage(input.status, input.page)
  return { anime: result.anime, totalPages: result.totalPages }
}

export async function searchAnime(query: string, genreSlug?: string): Promise<SearchResult[]> {
  const input = decodeInput(searchSchema, { query, genreSlug })
  if (!input) throw new Error('Invalid search request')
  const trimmed = input.query.trim()
  if (!trimmed) return []
  const slug = input.genreSlug?.trim().toLowerCase() || undefined
  return searchCatalog({ query: trimmed, genreSlug: slug })
}

export async function fetchGenrePage(slug: string, page: number): Promise<PageData<GenreAnimeCard>> {
  const input = decodeInput(genrePageSchema, { slug, page })
  if (!input || !input.slug.trim()) throw new Error('Invalid genre page request')
  const result = await getGenreAnimePage(input.slug, input.page)
  if (!result) throw new Error('Genre not found')
  return { anime: result.anime, totalPages: result.totalPages }
}

export async function fetchRecommendations(
  history: RecommendationHistoryItem[],
  page: number,
): Promise<PageData<GenreAnimeCard>> {
  const input = decodeInput(recommendationSchema, { history, page })
  if (!input) throw new Error('Invalid recommendation request')
  if (input.history.length > RECOMMENDATION_HISTORY_LIMIT) throw new Error('Too many history items')
  const result = await getRecommendations(normalizeHistory(input.history), input.page)
  return { anime: result.anime, totalPages: result.totalPages }
}

export async function fetchSummaries(malIds: number[]): Promise<AnimeSummary[]> {
  const raw = decodeInput(malIdList, malIds)
  if (!raw) throw new Error('Invalid summary request')
  const ids = raw
    .filter((value): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0)
    .slice(0, MAX_SUMMARY_IDS)
  return ids.length > 0 ? readAnimeSummaries(ids) : []
}
