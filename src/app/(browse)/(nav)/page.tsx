import { Suspense } from 'react'
import { AnimeGrid } from '#lib/components/AnimeGrid'
import { EmptyState } from '#lib/components/EmptyState'
import type { AnimeCard, PageData } from '#lib/types'
import { animePage } from '#lib/server/data'
import { preloadPoster } from '#lib/server/preload'

const empty: PageData<AnimeCard> = { anime: [], totalPages: 1 }

export default function HomePage() {
  return (
    <section>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
    </section>
  )
}

async function HomeContent() {
  const home = await Promise.allSettled([animePage('ONGOING', 1), animePage('COMPLETED', 1)])
  const ongoing = home[0].status === 'fulfilled' ? home[0].value : empty
  const completed = home[1].status === 'fulfilled' ? home[1].value : empty
  const failed = home.some(result => result.status === 'rejected')

  if (failed) return <EmptyState />

  preloadPoster(ongoing.anime[0]?.thumbnail)

  return (
    <AnimeGrid
      pageType="ONGOING"
      initialData={ongoing}
      nextPageType="COMPLETED"
      nextInitialData={completed}
      nextShowDay={false}
    />
  )
}

function HomeSkeleton() {
  return (
    <div className="anime-grid">
      {Array.from({ length: 12 }, (_, index) => (
        <div
          key={index}
          className="aspect-[3/4] w-full max-w-[200px] animate-pulse rounded-t-lg bg-white/10 [@media(max-height:600px)]:max-w-[150px]"
        />
      ))}
    </div>
  )
}
