import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { GenreGrid } from '@/components/browse/GenreGrid'
import { genreList, genrePage } from '@/modules/read-model'
import { SITE_NAME } from '@/shared/site'

type GenrePageProps = { params: Promise<{ genreSlug: string }> }

async function resolveGenreName(slug: string): Promise<string> {
  const genres = await genreList().catch(() => [])
  return genres.find(genre => genre.slug === slug)?.name ?? slug
}

export async function generateMetadata({ params }: GenrePageProps): Promise<Metadata> {
  const { genreSlug } = await params
  const slug = (genreSlug || '').toLowerCase()
  const genreName = await resolveGenreName(slug)
  return {
    title: genreName,
    description: `Daftar anime genre ${genreName} subtitle Indonesia di ${SITE_NAME}. Streaming tanpa iklan, tanpa komentar, tanpa popup.`,
    alternates: { canonical: `/${slug}` },
  }
}

export default async function GenrePage({ params }: GenrePageProps) {
  const { genreSlug } = await params
  const slug = (genreSlug || '').toLowerCase()
  const genres = await genreList().catch(() => [])
  if (genres.length > 0 && !genres.some(genre => genre.slug === slug)) notFound()
  const genreName = genres.find(genre => genre.slug === slug)?.name ?? slug
  const initialData = (await genrePage(slug, 1).catch(() => null)) ?? undefined
  return (
    <>
      <h1 className="sr-only">Anime genre {genreName}</h1>
      <GenreGrid genreSlug={slug} initialData={initialData} />
    </>
  )
}
