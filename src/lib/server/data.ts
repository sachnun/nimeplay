import { cache } from 'react'
import { getAnimeSummaries, getAnimeDetail } from './utils/db/queries/detail'
import { listAnimePage } from './utils/db/queries/catalog'
import { getEpisodeNumbers, resolveEpisode } from './utils/db/queries/episodes'
import { getGenreAnimePage, getGenreList } from './utils/db/queries/genres'
import { getEpisodeData } from './episode-data'

export const animePage = cache(listAnimePage)
export const animeDetail = cache(getAnimeDetail)
export const animeSummaries = cache(getAnimeSummaries)
export const episodeNumbers = cache(getEpisodeNumbers)
export const resolvedEpisode = cache(resolveEpisode)
export const genrePage = cache(getGenreAnimePage)
export const genreList = cache(getGenreList)
export const episodeInfo = cache((malId: number, episodeNumber: number) =>
  getEpisodeData(malId, episodeNumber, { stream: false }),
)
