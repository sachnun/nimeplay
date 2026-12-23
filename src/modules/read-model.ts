import { cache } from 'react'
import { getAnimeSummaries, getAnimeDetail } from '@/modules/catalog/queries'
import { listAnimePage } from '@/modules/catalog/pages'
import { getEpisodeNumbers, getPlayableEpisodeNumbers, resolveEpisode } from '@/modules/episodes/queries'
import { getGenreAnimePage, getGenreList } from '@/modules/catalog/genres'
import { listCatalogEntries } from '@/modules/catalog/sitemap'
import { findReadyVideo } from '@/modules/videos/store'

export const readAnimePage = cache(listAnimePage)
export const readAnimeDetail = cache(getAnimeDetail)
export const readAnimeSummaries = cache(getAnimeSummaries)
export const readEpisodeNumbers = cache(getEpisodeNumbers)
export const readPlayableEpisodeNumbers = cache(getPlayableEpisodeNumbers)
export const readResolvedEpisode = cache(resolveEpisode)
export const readReadyVideo = cache(findReadyVideo)
export const readGenrePage = cache(getGenreAnimePage)
export const readGenreList = cache(getGenreList)
export const readAnimeCatalog = cache(listCatalogEntries)
