import type { Metadata } from 'next'
import { ForYouGrid } from '@/components/browse/ForYouGrid'

export const metadata: Metadata = {
  title: 'For You',
  robots: { index: false, follow: true },
}

export default function ForYouPage() {
  return (
    <section>
      <h1 className="sr-only">Rekomendasi untukmu</h1>
      <ForYouGrid />
    </section>
  )
}
