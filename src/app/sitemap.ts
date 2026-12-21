import type { MetadataRoute } from 'next'
import { readAnimeCatalog, readGenreList } from '@/modules/read-model'
import { SITE_URL } from '@/shared/site'
import { animePath } from '@/shared/navigation'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [genres, catalog] = await Promise.all([readGenreList().catch(() => []), readAnimeCatalog().catch(() => [])])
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
      url: `${SITE_URL}${animePath(entry.malId)}`,
      lastModified: entry.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ]
}
