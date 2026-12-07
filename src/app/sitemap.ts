import type { MetadataRoute } from 'next'
import { animeCatalog, genreList } from '#lib/server/data'
import { SITE_URL } from '#lib/shared/site'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [genres, catalog] = await Promise.all([genreList().catch(() => []), animeCatalog().catch(() => [])])
  const now = new Date()

  return [
    { url: SITE_URL, lastModified: now, changeFrequency: 'daily', priority: 1 },
    ...genres.map(genre => ({
      url: `${SITE_URL}/${genre.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
    ...catalog.map(entry => ({
      url: `${SITE_URL}/anime/${entry.malId}`,
      lastModified: entry.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ]
}
