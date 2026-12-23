import type { AnimeStatus } from '@/shared/types'

export type { AnimeCard, AnimeCharacter, AnimeDetail, Genre, GenreAnimeCard, SearchResult } from '@/shared/types'
export type { AnimeStatus } from '@/shared/types'

export interface EpisodeStream {
  playUrl: string
  kind: 'hls' | 'file'
  quality: string
}

export interface EpisodeMeta {
  title: string
  qualities: string[]
}

export interface EpisodeInfo {
  anime: { malId: number; title: string; thumbnail: string }
  episodeNumber: number
  episode: EpisodeMeta
  episodes: number[]
}

interface SkipInterval {
  startTime: number
  endTime: number
}

export interface SkipTime {
  interval: SkipInterval
  skipType: 'op' | 'ed' | 'mixed-op' | 'mixed-ed' | 'recap'
  skipId: string
  episodeLength: number
}

export interface OtakudesuInfo {
  score: string
  status: string
  type: string
  duration: string
  studio: string
  releaseDate: string
}

export interface PageData<T> {
  anime: T[]
  totalPages: number
}

export interface AnimeSummary {
  malId: number
  title: string
  thumbnail: string
  status: AnimeStatus
  latestEpisode: number
}

export type WatchProgressStatus = 'unstarted' | 'in_progress' | 'completed'

export interface WatchProgress {
  currentTime: number
  duration: number
  updatedAt: number
  malId: number
  episodeNumber: number
  latestEpisode?: number
}


export interface EpisodePlayerProps {
  malId: number
  episodeNumber: number
  episode: EpisodeMeta
  episodes: number[]
  animeTitle: string
  animeThumbnail: string
  initialStream?: EpisodeStream | null
}
