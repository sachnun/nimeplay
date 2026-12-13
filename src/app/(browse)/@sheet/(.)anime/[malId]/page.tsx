import type { Metadata } from 'next'
import { animeMetadata } from '@/modules/catalog/metadata'
import { AnimeSheet } from './AnimeSheet'

type AnimePageProps = { params: Promise<{ malId: string }> }

export async function generateMetadata({ params }: AnimePageProps): Promise<Metadata> {
  return animeMetadata((await params).malId)
}

export default function Page() {
  return <AnimeSheet />
}
