import type { Metadata } from 'next'
import { animeMetadata } from '#lib/server/metadata'
import { AnimeSheet } from './AnimeSheet'

export async function generateMetadata({ params }: PageProps<'/anime/[malId]'>): Promise<Metadata> {
  return animeMetadata((await params).malId)
}

export default function Page() {
  return <AnimeSheet />
}
