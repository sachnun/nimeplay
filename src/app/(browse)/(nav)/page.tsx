import type { Metadata } from 'next'
import { AnimeGrid } from '#lib/components/AnimeGrid'
import { animePage } from '#lib/server/data'
import { SITE_NAME } from '#lib/shared/site'

export const revalidate = 300

export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

export default async function HomePage() {
  const initialData = await animePage('ONGOING', 1).catch(() => undefined)
  return (
    <section>
      <h1 className="sr-only">{SITE_NAME} — Nonton anime subtitle Indonesia tanpa iklan</h1>
      <AnimeGrid pageType="ONGOING" initialData={initialData} nextPageType="COMPLETED" nextShowDay={false} />
    </section>
  )
}
