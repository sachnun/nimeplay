import { AnimeGrid } from '#lib/components/AnimeGrid'
import { EmptyState } from '#lib/components/EmptyState'
import type { AnimeCard, PageData } from '#lib/types'
import { animePage } from '#lib/server/data'


const empty: PageData<AnimeCard> = { anime: [], totalPages: 1 }

export default async function HomePage() {
  const home = await Promise.allSettled([animePage('ONGOING', 1), animePage('COMPLETED', 1)])
  const ongoing = home[0].status === 'fulfilled' ? home[0].value : empty
  const completed = home[1].status === 'fulfilled' ? home[1].value : empty
  const failed = home.some(result => result.status === 'rejected')

  return (
    <section>
      {failed ? <EmptyState /> : <AnimeGrid pageType="ONGOING" initialData={ongoing} nextPageType="COMPLETED" nextInitialData={completed} nextShowDay={false} />}
    </section>
  )
}
