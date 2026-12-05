import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { AnimeDetailContent } from '#lib/components/AnimeDetailContent'
import { animeDetail } from '#lib/server/data'
import { preloadPoster } from '#lib/server/preload'
import { SITE_DESCRIPTION, SITE_NAME } from '#lib/shared/site'
import type { AnimeDetail } from '#lib/shared/types'

const DESCRIPTION_LIMIT = 160

export const revalidate = 300

async function loadAnime(rawMalId: string) {
  const malId = Number(rawMalId) || 0
  if (malId <= 0) return null
  return animeDetail(malId)
}

function describe(detail: AnimeDetail): string {
  const synopsis = detail.synopsis.replace(/\s+/g, ' ').trim()
  if (!synopsis) return SITE_DESCRIPTION
  if (synopsis.length <= DESCRIPTION_LIMIT) return synopsis
  const truncated = synopsis.slice(0, DESCRIPTION_LIMIT)
  const boundary = truncated.lastIndexOf(' ')
  return `${truncated.slice(0, boundary > 0 ? boundary : DESCRIPTION_LIMIT).trimEnd()}…`
}

export async function generateMetadata({ params }: PageProps<'/anime/[malId]'>): Promise<Metadata> {
  const detail = await loadAnime((await params).malId).catch(() => null)
  if (!detail) return { title: SITE_NAME }

  const description = describe(detail)
  const path = `/anime/${detail.malId}`
  const title = detail.japanese ? `${detail.title} (${detail.japanese})` : detail.title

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

export default function AnimePage({ params }: PageProps<'/anime/[malId]'>) {
  return (
    <Suspense fallback={<AnimeDetailSkeleton />}>
      <AnimePageContent params={params} />
    </Suspense>
  )
}

async function AnimePageContent({ params }: { params: PageProps<'/anime/[malId]'>['params'] }) {
  const detail = await loadAnime((await params).malId)
  if (!detail) redirect('/')
  preloadPoster(detail.thumbnail)

  return (
    <div className="grid min-h-dvh">
      <AnimeDetailContent anime={detail} />
    </div>
  )
}

function AnimeDetailSkeleton() {
  return (
    <div className="min-h-dvh px-6 py-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 h-7 w-20 rounded-full bg-white/10 animate-pulse" />
        <div className="flex items-start gap-4">
          <div className="h-44 w-32 shrink-0 rounded-lg bg-white/10 animate-pulse sm:h-56 sm:w-40 lg:h-64 lg:w-48" />
          <div className="flex-1 space-y-3">
            <div className="h-8 w-2/3 rounded bg-white/10 animate-pulse" />
            <div className="h-4 w-1/3 rounded bg-white/10 animate-pulse" />
            <div className="h-4 w-1/2 rounded bg-white/10 animate-pulse" />
          </div>
        </div>
        <div className="mt-8 h-3 w-full rounded bg-white/10 animate-pulse" />
        <div className="mt-3 h-3 w-5/6 rounded bg-white/10 animate-pulse" />
      </div>
    </div>
  )
}
