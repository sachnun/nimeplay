import { cache } from 'react'
import { getAnimeSummaries, getAnimeDetail } from '@/modules/catalog/queries'
import { listAnimePage } from '@/modules/catalog/pages'
import { getEpisodeNumbers, resolveEpisode } from '@/modules/episodes/queries'
import { getGenreAnimePage, getGenreList } from '@/modules/catalog/genres'
import { listCatalogEntries } from '@/modules/catalog/sitemap'

export const animePage = cache(listAnimePage)
export const animeDetail = cache(getAnimeDetail)
export const animeSummaries = cache(getAnimeSummaries)
export const episodeNumbers = cache(getEpisodeNumbers)
export const resolvedEpisode = cache(resolveEpisode)
export const genrePage = cache(getGenreAnimePage)
export const genreList = cache(getGenreList)
export const animeCatalog = cache(listCatalogEntries)
