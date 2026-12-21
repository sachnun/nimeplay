'use client'

import dynamic from 'next/dynamic'
import type { EpisodePlayerProps } from '@/shared/types/player'
import { PlayerFallback } from '@/components/player/PlayerSkeleton'

const EpisodePlayerView = dynamic(
  () => import('@/components/player/EpisodePlayerView').then(module => module.EpisodePlayerView),
  { ssr: false, loading: PlayerFallback },
)

export function EpisodePlayer(props: EpisodePlayerProps) {
  return <EpisodePlayerView {...props} />
}
