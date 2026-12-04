import type {
  AnimeDetail,
  AnimeSummary,
  EpisodeInfo,
  EpisodeResponse,
  EpisodeStream,
  Genre,
  GenreAnimeCard,
  PageData,
  SearchResult,
} from '#lib/types'
import type { AnimeCard } from '#lib/shared/types'

export type AnimeStatus = 'ONGOING' | 'COMPLETED'

interface ApiList<T> {
  data: T[]
  page: number
  totalPages: number
}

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
  return fetchJson<ApiList<AnimeCard>>(`/api/v1/anime?${params.toString()}`).then(toPageData)
}

export function searchAnime(query: string, genreSlug?: string): Promise<SearchResult[]> {
  const params = new URLSearchParams({ q: query })
  if (genreSlug) params.set('genre', genreSlug)
  return fetchJson<ApiList<SearchResult>>(`/api/v1/anime?${params.toString()}`).then(response => response.data)
}

export function fetchGenrePage(slug: string, page: number): Promise<PageData<GenreAnimeCard>> {
  const params = new URLSearchParams({ page: String(page) })
  return fetchJson<ApiList<GenreAnimeCard>>(`/api/v1/genre/${encodeURIComponent(slug)}?${params.toString()}`).then(
    toPageData,
  )
}

export function fetchGenres(): Promise<Genre[]> {
  return fetchJson<{ data: Genre[] }>('/api/v1/genres').then(response => response.data)
}

export function fetchAnimeDetail(malId: number): Promise<AnimeDetail> {
  return fetchJson(`/api/v1/anime/${malId}`)
}

export function fetchSummaries(malIds: number[]): Promise<AnimeSummary[]> {
  if (malIds.length === 0) return Promise.resolve([])
  const params = new URLSearchParams()
  for (const malId of malIds) params.append('malId', String(malId))
  return fetchJson<{ data: AnimeSummary[] }>(`/api/summaries?${params.toString()}`).then(response => response.data)
}

export function fetchEpisodeInfo(malId: number, episodeNumber: number): Promise<EpisodeInfo> {
  const params = new URLSearchParams({ stream: '0' })
  return fetchJson<EpisodeResponse>(`/api/v1/anime/${malId}/${episodeNumber}?${params.toString()}`).then(toEpisodeInfo)
}

export function fetchEpisodeStream(
  malId: number,
  episodeNumber: number,
  server?: string,
  quality?: string,
): Promise<EpisodeStream | null> {
  const params = new URLSearchParams({ stream: '1' })
  if (server) params.set('server', server)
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
      thumbnail: response.thumbnail,
      sources: response.servers,
    },
    episodes: response.episodes,
  }
}

export async function fetchSkipTimes(
  malId: number,
  episode: number,
  episodeLength: number,
): Promise<import('#lib/types').SkipTime[]> {
  try {
    const response = await fetch('/api/v1/skip', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ malId, episode, episodeLength: Math.floor(episodeLength) }),
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) return []
    const data = (await response.json()) as { found: boolean; results: import('#lib/types').SkipTime[] }
    return data.found ? data.results : []
  } catch {
    return []
  }
}
