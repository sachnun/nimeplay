'use server'

import type {
  AnimeStatus,
  AnimeSummary,
  EpisodeInfo,
  EpisodeResponse,
  EpisodeStream,
  PageData,
  SkipTime,
  WatchProgress,
} from '#lib/types'
import type { AnimeCard, AnimeDetail, GenreAnimeCard, SearchResult } from '#lib/shared/types'
import { animeDetail, animePage, animeSummaries, genrePage } from './server/data'
import { getEpisodeData, getEpisodeStream } from './server/episode-data'
import {
  MAX_PROGRESS_ITEMS,
  clearProgress,
  currentUserId,
  loadProgress,
  removeProgress,
  saveProgress,
} from './server/progress'
import { isValidSkipInput, requestSkipTimes } from './server/utils/aniskip'
import { searchAnime as searchAnimeRows } from './server/utils/db/queries/search'

function toEpisodeInfo(response: EpisodeResponse): EpisodeInfo {
  return {
    episodeNumber: response.episodeNumber,
    episode: {
      title: response.title,
      thumbnail: response.thumbnail,
      sources: response.servers,
    },
    episodes: response.episodes,
  }
}

function toWatchProgress(rows: Awaited<ReturnType<typeof loadProgress>>): WatchProgress[] {
  return rows.map(row => ({
    malId: row.malId,
    episodeNumber: row.episodeNumber,
    currentTime: row.currentTime,
    duration: row.duration,
    updatedAt: row.updatedAt,
    ...(row.latestEpisode == null ? {} : { latestEpisode: row.latestEpisode }),
  }))
}

export async function fetchAnimePage(status: AnimeStatus, page: number): Promise<PageData<AnimeCard>> {
  const result = await animePage(status, Math.max(1, Math.floor(page)))
  return { anime: result.anime, totalPages: result.totalPages }
}

export async function searchAnime(query: string, genreSlug?: string): Promise<SearchResult[]> {
  return searchAnimeRows({ query, genreSlug })
}

export async function fetchGenrePage(slug: string, page: number): Promise<PageData<GenreAnimeCard>> {
  const result = await genrePage(slug, Math.max(1, Math.floor(page)))
  if (!result) throw new Error('Genre not found')
  return { anime: result.anime, totalPages: result.totalPages }
}

export async function fetchSummaries(malIds: number[]): Promise<AnimeSummary[]> {
  return animeSummaries(malIds.slice(0, 100))
}

export async function fetchAnimeDetail(malId: number): Promise<AnimeDetail> {
  const detail = await animeDetail(malId)
  if (!detail) throw new Error('Anime not found')
  return detail
}

export async function fetchEpisodeInfo(malId: number, episodeNumber: number): Promise<EpisodeInfo> {
  const data = await getEpisodeData(malId, episodeNumber, { stream: false })
  if (!data) throw new Error('Episode not found')
  return toEpisodeInfo(data)
}

export async function fetchEpisodeStream(
  malId: number,
  episodeNumber: number,
  server?: string,
  quality?: string,
): Promise<EpisodeStream | null> {
  return getEpisodeStream(malId, episodeNumber, server, quality)
}

export async function fetchSkipTimes(malId: number, episode: number, episodeLength: number): Promise<SkipTime[]> {
  if (!isValidSkipInput(malId, episode, episodeLength)) return []
  try {
    return await requestSkipTimes(malId, episode, episodeLength)
  } catch {
    return []
  }
}

export async function pullWatchProgress(): Promise<WatchProgress[]> {
  const userId = await currentUserId()
  if (!userId) throw new Error('Unauthorized')
  return toWatchProgress(await loadProgress(userId))
}

export async function pushWatchProgress(items: WatchProgress[]): Promise<void> {
  const userId = await currentUserId()
  if (!userId) throw new Error('Unauthorized')
  if (!Array.isArray(items) || items.length === 0) return
  if (items.length > MAX_PROGRESS_ITEMS) throw new Error('Too many progress items')
  await saveProgress(userId, items)
}

export async function removeWatchProgress(malId: number): Promise<void> {
  const userId = await currentUserId()
  if (!userId) throw new Error('Unauthorized')
  await removeProgress(userId, malId)
}

export async function clearWatchProgress(): Promise<void> {
  const userId = await currentUserId()
  if (!userId) throw new Error('Unauthorized')
  await clearProgress(userId)
}
