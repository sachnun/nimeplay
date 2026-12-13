import type { Metadata } from 'next'
import { AnimeGrid } from '@/components/anime/AnimeGrid'
import { animePage } from '@/modules/read-model'
import { SITE_NAME } from '@/shared/site'

export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const initialData = await animePage('ONGOING', 1).catch(() => undefined)
  return (
    <section>
      <h1 className="sr-only">{SITE_NAME} — Nonton anime subtitle Indonesia tanpa iklan</h1>
      <AnimeGrid pageType="ONGOING" initialData={initialData} nextPageType="COMPLETED" nextShowDay={false} />
    </section>
  )
}
