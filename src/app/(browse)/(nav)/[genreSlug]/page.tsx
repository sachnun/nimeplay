import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { GenreGrid } from '#lib/components/GenreGrid'
import { genreList, genrePage as loadGenrePage } from '#lib/server/data'
import { preloadPoster } from '#lib/server/preload'

export const revalidate = 300

async function resolveGenre(rawSlug: string) {
  const slug = (rawSlug || '').toLowerCase()
  const [genres, genrePage] = await Promise.all([genreList(), loadGenrePage(slug, 1)])
  return { slug, genres, genrePage }
}

export async function generateMetadata({ params }: PageProps<'/[genreSlug]'>): Promise<Metadata> {
  const { genreSlug } = await params
  const slug = (genreSlug || '').toLowerCase()
  const genres = await genreList().catch(() => [])
  const genreName = genres.find(genre => genre.slug === slug)?.name ?? slug
  return { title: genreName }
}

export default function GenrePage({ params }: PageProps<'/[genreSlug]'>) {
  return (
    <Suspense fallback={<GenreSkeleton />}>
      <GenrePageContent params={params} />
    </Suspense>
  )
}

async function GenrePageContent({ params }: { params: PageProps<'/[genreSlug]'>['params'] }) {
  const { genreSlug } = await params
  const { slug, genrePage } = await resolveGenre(genreSlug)
  if (!genrePage) notFound()

  preloadPoster(genrePage.anime[0]?.thumbnail)

  return <GenreGrid genreSlug={slug} initialData={genrePage} />
}

function GenreSkeleton() {
  return (
    <div className="anime-grid">
      {Array.from({ length: 18 }, (_, index) => (
        <div key={index} className="aspect-[3/4] w-full max-w-[200px] rounded-lg bg-white/10 animate-pulse" />
      ))}
    </div>
  )
}
