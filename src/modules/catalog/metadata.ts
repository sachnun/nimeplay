import type { Metadata } from 'next'
import { formatAnimeTitle, SITE_DESCRIPTION, SITE_NAME } from '@/shared/site'
import { animePath } from '@/shared/navigation'
import type { AnimeDetail } from '@/shared/types'
import { readAnimeDetail } from '@/modules/read-model'

const DESCRIPTION_LIMIT = 160

function describe(detail: AnimeDetail): string {
  const synopsis = detail.synopsis.replace(/\s+/g, ' ').trim()
  if (!synopsis) return SITE_DESCRIPTION
  if (synopsis.length <= DESCRIPTION_LIMIT) return synopsis
  const truncated = synopsis.slice(0, DESCRIPTION_LIMIT)
  const boundary = truncated.lastIndexOf(' ')
  return `${truncated.slice(0, boundary > 0 ? boundary : DESCRIPTION_LIMIT).trimEnd()}…`
}

interface PageMetadataInput {
  title: string
  description: string
  path: string
  type?: 'website' | 'video.tv_show' | 'video.episode'
  keywords?: string[]
  image?: { url: string; alt: string }
}

export function buildPageMetadata({
  title,
  description,
  path,
  type = 'website',
  keywords,
  image,
}: PageMetadataInput): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    ...(keywords ? { keywords } : {}),
    openGraph: {
      type,
      url: path,
      siteName: SITE_NAME,
      title,
      description,
      images: image ? [image] : undefined,
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: image ? [image.url] : undefined,
    },
  }
}

function buildAnimeMetadata(detail: AnimeDetail | null): Metadata {
  if (!detail) return { title: SITE_NAME }

  const title = formatAnimeTitle(detail.title, detail.japanese)

  return buildPageMetadata({
    title,
    description: describe(detail),
    path: animePath(detail.malId),
    type: 'video.tv_show',
    keywords: detail.genres.map(genre => genre.name),
    ...(detail.thumbnail ? { image: { url: detail.thumbnail, alt: detail.title } } : {}),
  })
}

export async function animeMetadata(rawMalId: string): Promise<Metadata> {
  const malId = Number(rawMalId) || 0
  if (malId <= 0) return buildAnimeMetadata(null)
  const detail = await readAnimeDetail(malId).catch(() => null)
  return buildAnimeMetadata(detail)
}
