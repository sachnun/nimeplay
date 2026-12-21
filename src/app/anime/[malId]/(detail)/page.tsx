import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AnimeDetailContent } from '@/components/anime/AnimeDetailContent'
import { JsonLd } from '@/components/ui/JsonLd'
import { ProgressProvider } from '@/components/ui/ProgressProvider'
import { getSessionAnimeProgress, getSessionProgress } from '@/modules/progress/progress-session'
import { readAnimeDetail } from '@/modules/read-model'
import { animeMetadata } from '@/modules/catalog/metadata'
import { preloadPoster } from '@/server/preload'
import { animeJsonLd, breadcrumbJsonLd } from '@/modules/catalog/structured-data'
import { animePath } from '@/shared/navigation'

type AnimePageProps = { params: Promise<{ malId: string }> }

async function loadAnime(rawMalId: string) {
  const malId = Number(rawMalId) || 0
  if (malId <= 0) return null
  return readAnimeDetail(malId)
}

export async function generateMetadata({ params }: AnimePageProps): Promise<Metadata> {
  return animeMetadata((await params).malId)
}

export default async function AnimePage({ params }: AnimePageProps) {
  const detail = await loadAnime((await params).malId)
  if (!detail) redirect('/')
  preloadPoster(detail.thumbnail)
  const [progress, animeProgress] = await Promise.all([
    getSessionProgress(),
    getSessionAnimeProgress(detail.malId),
  ])

  return (
    <div className="grid min-h-dvh">
      <JsonLd data={animeJsonLd(detail)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: detail.title, path: animePath(detail.malId) },
        ])}
      />
      <ProgressProvider seed={progress} episodeSeed={animeProgress}>
        <AnimeDetailContent anime={detail} />
      </ProgressProvider>
    </div>
  )
}
