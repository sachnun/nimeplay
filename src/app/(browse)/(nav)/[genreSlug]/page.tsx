import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { GenreGrid } from '#lib/components/GenreGrid'
import { genreList } from '#lib/server/data'

export const revalidate = 300

export async function generateMetadata({ params }: PageProps<'/[genreSlug]'>): Promise<Metadata> {
  const { genreSlug } = await params
  const slug = (genreSlug || '').toLowerCase()
  const genres = await genreList().catch(() => [])
  const genreName = genres.find(genre => genre.slug === slug)?.name ?? slug
  return { title: genreName }
}

export default async function GenrePage({ params }: PageProps<'/[genreSlug]'>) {
  const { genreSlug } = await params
  const slug = (genreSlug || '').toLowerCase()
  const genres = await genreList().catch(() => [])
  if (genres.length > 0 && !genres.some(genre => genre.slug === slug)) notFound()
  return <GenreGrid genreSlug={slug} />
}
