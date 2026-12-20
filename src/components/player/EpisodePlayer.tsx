'use client'

import dynamic from 'next/dynamic'
import type { EpisodePlayerProps } from '@/components/player/EpisodePlayerClient'

function PlayerFallback() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black">
      <span className="text-xs font-medium tracking-[0.08em] text-white/40">MEMUAT PEMUTAR…</span>
    </div>
  )
}

const EpisodePlayerClient = dynamic(
  () => import('@/components/player/EpisodePlayerClient').then(module => module.EpisodePlayerClient),
  { ssr: false, loading: PlayerFallback },
)

export function EpisodePlayer(props: EpisodePlayerProps) {
  return <EpisodePlayerClient {...props} />
}
