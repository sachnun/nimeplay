import type {
  AnimeSummary,
  EpisodeInfo,
  EpisodeResponse,
  EpisodeStream,
  GenreAnimeCard,
  PageData,
  SearchResult,
} from '@/shared/types/player'
import type { AnimeCard, AnimeDetail } from '@/shared/types'
import type { RecommendationHistoryItem } from '@/shared/recommendations'

export type AnimeStatus = 'ONGOING' | 'COMPLETED'

interface ApiList<T> {
  data: T[]
  page: number
  totalPages: number
}

const SKIP_TIMEOUT_MS = 6000
const API_PATHS = {
  anime: '/api/v1/anime',
  genre: '/api/v1/genre',
  summaries: '/api/summaries',
  recommendations: '/api/recommendations',
  skip: '/api/v1/skip',
} as const

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) throw new Error(`Request failed: ${response.status}`)
  return response.json() as Promise<T>
}

function toPageData<T>(response: ApiList<T>): PageData<T> {
  return { anime: response.data, totalPages: response.totalPages }
}

export function fetchAnimePage(status: AnimeStatus, page: number): Promise<PageData<AnimeCard>> {
  const params = new URLSearchParams({ type: status, page: String(page) })
  return fetchJson<ApiList<AnimeCard>>(`${API_PATHS.anime}?${params.toString()}`).then(toPageData)
}

export function searchAnime(query: string, genreSlug?: string): Promise<SearchResult[]> {
  const params = new URLSearchParams({ q: query })
  if (genreSlug) params.set('genre', genreSlug)
  return fetchJson<ApiList<SearchResult>>(`/api/v1/anime?${params.toString()}`).then(response => response.data)
}

export function fetchGenrePage(slug: string, page: number): Promise<PageData<GenreAnimeCard>> {
  const params = new URLSearchParams({ page: String(page) })
  return fetchJson<ApiList<GenreAnimeCard>>(`${API_PATHS.genre}/${encodeURIComponent(slug)}?${params.toString()}`).then(
    toPageData,
  )
}

export function fetchRecommendations(
  history: RecommendationHistoryItem[],
  page: number,
): Promise<PageData<GenreAnimeCard>> {
  return fetchJson<ApiList<GenreAnimeCard>>(API_PATHS.recommendations, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ history, page }),
  }).then(toPageData)
}

export function fetchSummaries(malIds: number[]): Promise<AnimeSummary[]> {
  if (malIds.length === 0) return Promise.resolve([])
  const params = new URLSearchParams()
  for (const malId of malIds) params.append('malId', String(malId))
  return fetchJson<{ data: AnimeSummary[] }>(`${API_PATHS.summaries}?${params.toString()}`).then(response => response.data)
}

export function fetchAnimeDetail(malId: number): Promise<AnimeDetail> {
  return fetchJson<AnimeDetail>(`${API_PATHS.anime}/${malId}`)
}

export function fetchEpisodeInfo(malId: number, episodeNumber: number): Promise<EpisodeInfo> {
  const params = new URLSearchParams({ stream: '0' })
  return fetchJson<EpisodeResponse>(`${API_PATHS.anime}/${malId}/${episodeNumber}?${params.toString()}`).then(toEpisodeInfo)
}

export function fetchEpisodeStream(
  malId: number,
  episodeNumber: number,
  quality?: string,
): Promise<EpisodeStream | null> {
  const params = new URLSearchParams({ stream: '1' })
  if (quality) params.set('quality', quality)
  return fetchJson<EpisodeResponse>(`/api/v1/anime/${malId}/${episodeNumber}?${params.toString()}`).then(
    response => response.stream,
  )
}

function toEpisodeInfo(response: EpisodeResponse): EpisodeInfo {
  return {
    anime: response.anime,
    episodeNumber: response.episodeNumber,
    episode: {
      title: response.title,
      qualities: response.qualities,
    },
    episodes: response.episodes,
  }
}

export async function fetchSkipTimes(
  malId: number,
  episode: number,
  episodeLength: number,
): Promise<import('@/shared/types/player').SkipTime[]> {
  try {
    const response = await fetch(API_PATHS.skip, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ malId, episode, episodeLength: Math.floor(episodeLength) }),
      signal: AbortSignal.timeout(SKIP_TIMEOUT_MS),
    })
    if (!response.ok) return []
    const data = (await response.json()) as { found: boolean; results: import('@/shared/types/player').SkipTime[] }
    return data.found ? data.results : []
  } catch {
    return []
  }
}
