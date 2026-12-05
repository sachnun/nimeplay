import { AnimeGrid } from '#lib/components/AnimeGrid'

export const revalidate = 300

export default function HomePage() {
  return (
    <section>
      <AnimeGrid pageType="ONGOING" nextPageType="COMPLETED" nextShowDay={false} />
    </section>
  )
}
