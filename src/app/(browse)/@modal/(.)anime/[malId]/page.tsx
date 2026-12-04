import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AnimeDetailSheet } from '#lib/components/AnimeDetailSheet'
import { AnimeDetailContent } from '#lib/components/AnimeDetailContent'
import { animeDetail } from '#lib/server/data'

export async function generateMetadata({ params }: PageProps<'/anime/[malId]'>): Promise<Metadata> {
  const malId = Number((await params).malId) || 0
  const detail = malId > 0 ? await animeDetail(malId).catch(() => null) : null
  return { title: detail?.title ?? 'Nimeplay' }
}

export default function ModalAnimePage({ params }: PageProps<'/anime/[malId]'>) {
  return (
    <Suspense fallback={null}>
      <ModalAnimePageContent params={params} />
    </Suspense>
  )
}

async function ModalAnimePageContent({ params }: { params: PageProps<'/anime/[malId]'>['params'] }) {
  const malId = Number((await params).malId) || 0
  const detail = malId > 0 ? await animeDetail(malId).catch(() => null) : null
  if (!detail) return null

  return (
    <AnimeDetailSheet malId={detail.malId} thumbnail={detail.thumbnail} title={detail.title}>
      <AnimeDetailContent anime={detail} hideBack />
    </AnimeDetailSheet>
  )
}
