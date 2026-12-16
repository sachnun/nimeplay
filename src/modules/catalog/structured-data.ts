import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/shared/site'
import { animePath } from '@/shared/navigation'
import type { AnimeDetail } from '@/shared/types'

type JsonLd = Record<string, unknown>

export function websiteJsonLd(): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    inLanguage: 'id',
  }
}

export function animeJsonLd(detail: AnimeDetail): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'TVSeries',
    name: detail.title,
    alternateName: detail.japanese || undefined,
    url: `${SITE_URL}${animePath(detail.malId)}`,
    image: detail.thumbnail || undefined,
    description: detail.synopsis || undefined,
    genre: detail.genres.length > 0 ? detail.genres.map(genre => genre.name) : undefined,
    numberOfEpisodes: detail.episodes.length > 0 ? detail.episodes.length : undefined,
    inLanguage: 'id',
  }
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  }
}
