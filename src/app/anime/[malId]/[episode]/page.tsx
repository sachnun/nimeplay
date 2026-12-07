import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { EpisodePlayer } from '#lib/components/EpisodePlayer'
import { JsonLd } from '#lib/components/JsonLd'
import { LoadingShell } from '#lib/components/player/LoadingShell'
import { episodeNumbers as loadEpisodeNumbers, resolvedEpisode } from '#lib/server/data'
import { preloadPoster } from '#lib/server/preload'
import { breadcrumbJsonLd } from '#lib/server/structured-data'
import { episodeDescription, SITE_NAME } from '#lib/shared/site'

async function loadEpisodeHeader(rawMalId: string, rawEpisode: string) {
  const malId = Number(rawMalId) || 0
  const episodeNumber = Number(rawEpisode) || 0
  if (malId <= 0) return { malId, episodeNumber, data: null }
  const resolved = await resolvedEpisode(malId, episodeNumber)
  if (!resolved) return { malId, episodeNumber, data: null }
  const episodes = await loadEpisodeNumbers(resolved.animeId).catch(() => [])
  return {
    malId,
    episodeNumber,
    data: {
      anime: { malId, title: resolved.anime.title, thumbnail: resolved.anime.thumbnail },
      episodeNumber,
      episode: {
        title: `${resolved.anime.title} Episode ${episodeNumber}`,
        thumbnail: resolved.anime.thumbnail,
        sources: [],
      },
      episodes: episodes.length > 0 ? episodes : [],
    },
  }
}

export async function generateMetadata({ params }: PageProps<'/anime/[malId]/[episode]'>): Promise<Metadata> {
  const { malId, episode } = await params
  const malIdNumber = Number(malId) || 0
  const episodeNumber = Number(episode) || 0
  if (malIdNumber <= 0 || episodeNumber <= 0) return { title: SITE_NAME }

  const resolved = await resolvedEpisode(malIdNumber, episodeNumber).catch(() => null)
  if (!resolved) return { title: SITE_NAME }

  const title = `${resolved.anime.title} Episode ${episodeNumber}`
  const description = episodeDescription(resolved.anime.title, episodeNumber)
  const path = `/anime/${malIdNumber}/${episodeNumber}`
  const thumbnail = resolved.anime.thumbnail

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'video.episode',
      url: path,
      siteName: SITE_NAME,
      title,
      description,
      images: thumbnail ? [{ url: thumbnail, alt: resolved.anime.title }] : undefined,
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: thumbnail ? [thumbnail] : undefined,
    },
  }
}

export const revalidate = 300

export default function EpisodePage({ params }: PageProps<'/anime/[malId]/[episode]'>) {
  return (
    <Suspense fallback={<LoadingShell message="Menyiapkan player..." />}>
      <EpisodePageContent params={params} />
    </Suspense>
  )
}

async function EpisodePageContent({ params }: { params: PageProps<'/anime/[malId]/[episode]'>['params'] }) {
  const { malId, episode } = await params
  const header = await loadEpisodeHeader(malId, episode)
  if (!header.data) redirect(`/anime/${header.malId}`)
  preloadPoster(header.data.anime.thumbnail)

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: header.data.anime.title, path: `/anime/${header.data.anime.malId}` },
          { name: `Episode ${header.data.episodeNumber}`, path: `/anime/${header.data.anime.malId}/${header.data.episodeNumber}` },
        ])}
      />
      <EpisodePlayer
        key={`${header.data.anime.malId}-${header.data.episodeNumber}`}
        malId={header.data.anime.malId}
        episodeNumber={header.data.episodeNumber}
        episode={header.data.episode}
        episodes={header.data.episodes}
        animeTitle={header.data.anime.title}
        animeThumbnail={header.data.anime.thumbnail}
      />
    </>
  )
}
