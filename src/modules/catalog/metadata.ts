import type { Metadata } from 'next'
import { formatAnimeTitle, SITE_DESCRIPTION, SITE_NAME } from '@/shared/site'
import type { AnimeDetail } from '@/shared/types'
import { animeDetail } from '@/modules/read-model'

const DESCRIPTION_LIMIT = 160

function describe(detail: AnimeDetail): string {
  const synopsis = detail.synopsis.replace(/\s+/g, ' ').trim()
  if (!synopsis) return SITE_DESCRIPTION
  if (synopsis.length <= DESCRIPTION_LIMIT) return synopsis
  const truncated = synopsis.slice(0, DESCRIPTION_LIMIT)
  const boundary = truncated.lastIndexOf(' ')
  return `${truncated.slice(0, boundary > 0 ? boundary : DESCRIPTION_LIMIT).trimEnd()}…`
}

function buildAnimeMetadata(detail: AnimeDetail | null): Metadata {
  if (!detail) return { title: SITE_NAME }

  const description = describe(detail)
  const path = `/anime/${detail.malId}`
  const title = formatAnimeTitle(detail.title, detail.japanese)

  return {
    title,
    description,
    alternates: { canonical: path },
    keywords: detail.genres.map(genre => genre.name),
    openGraph: {
      type: 'video.tv_show',
      url: path,
      siteName: SITE_NAME,
      title,
      description,
      images: detail.thumbnail ? [{ url: detail.thumbnail, alt: detail.title }] : undefined,
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: detail.thumbnail ? [detail.thumbnail] : undefined,
    },
  }
}

export async function animeMetadata(rawMalId: string): Promise<Metadata> {
  const malId = Number(rawMalId) || 0
  if (malId <= 0) return buildAnimeMetadata(null)
  const detail = await animeDetail(malId).catch(() => null)
  return buildAnimeMetadata(detail)
}
