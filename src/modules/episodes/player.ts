import { Effect } from 'effect'
import { getPlayableEpisodeNumbers, resolveEpisode } from '@/modules/episodes/queries'
import { gphotoPlayPath } from '@/modules/gphoto/playback'
import { findReadyVideo } from '@/modules/videos/store'
import { runApp } from '@/server/runtime'
import type { EpisodeInfo, EpisodeStream } from '@/shared/types/player'

interface ResolvedEpisode {
  anime: { title: string; thumbnail: string }
  episodeNumber: number
  episodes: number[]
  qualities: string[]
  stream: EpisodeStream | null
}

async function loadResolvedEpisode(
  malId: number,
  episodeNumber: number,
  resolveStream: boolean,
): Promise<ResolvedEpisode | null> {
  const resolved = await resolveEpisode(malId, episodeNumber)
  if (!resolved) return null

  const video = await findReadyVideo(resolved.animeId, episodeNumber)
  if (!video?.gphotoMediaKey) return null

  const episodes = await runApp(Effect.promise(() => getPlayableEpisodeNumbers(resolved.animeId)))
  const label = video.qualityLabel || (video.height ? `${video.height}p` : 'auto')
  const stream = resolveStream
    ? {
        playUrl: await gphotoPlayPath(video.gphotoMediaKey, video.gphotoContentVersion, video.height),
        kind: 'file' as const,
        quality: label,
      }
    : null

  return {
    anime: resolved.anime,
    episodeNumber,
    episodes,
    qualities: [label],
    stream,
  }
}

export async function getEpisodeInfo(malId: number, episodeNumber: number): Promise<EpisodeInfo | null> {
  const data = await loadResolvedEpisode(malId, episodeNumber, false)
  if (!data) return null
  return {
    anime: { malId, ...data.anime },
    episodeNumber: data.episodeNumber,
    episode: {
      title: `${data.anime.title} Episode ${data.episodeNumber}`,
      qualities: data.qualities,
    },
    episodes: data.episodes,
  }
}

export async function getEpisodeStream(
  malId: number,
  episodeNumber: number,
  _quality: string,
): Promise<EpisodeStream | null> {
  const data = await loadResolvedEpisode(malId, episodeNumber, true)
  return data?.stream ?? null
}
