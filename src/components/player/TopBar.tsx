'use client'

import { ChevronLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { animePath, canGoBack } from '@/shared/navigation'

interface TopBarProps {
  title: string
  malId: number
  episodeCount: number
  currentEpisodeNum: number
  controlsVisible: boolean
  showEpisodes: boolean
  ontoggleEpisodes: () => void
}

export function TopBar({
  title,
  malId,
  episodeCount,
  currentEpisodeNum,
  controlsVisible,
  showEpisodes,
  ontoggleEpisodes,
}: TopBarProps) {
  const router = useRouter()

  function goBack() {
    const detailPath = animePath(malId)
    if (canGoBack()) router.back()
    else router.replace(detailPath)
  }

  return (
    <div
      className={`absolute top-0 left-0 right-0 z-20 px-4 md:px-8 pt-4 pb-12 bg-gradient-to-b from-black/80 via-black/40 to-transparent transition-opacity duration-300 pointer-events-none ${
        controlsVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className={`flex items-center gap-3 ${controlsVisible ? 'pointer-events-auto' : 'pointer-events-none'}`}>
        <button type="button" className="group/back flex items-center gap-3 min-w-0 cursor-pointer text-left" onClick={goBack}>
          <div className="gloss flex items-center justify-center w-9 h-9 shrink-0 rounded-full bg-white/15 group-hover/back:bg-white/25 transition-colors">
            <ChevronLeft className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-sm md:text-base font-semibold tracking-[-0.006em] text-white/90 truncate">{title}</h1>
        </button>
        <div className="flex-1" />
        {episodeCount > 1 ? (
          <button
            className={`hidden [@media_(hover:none)_and_(pointer:coarse)_and_(max-width:767px)_and_(orientation:portrait)]:flex player-toggle ${
              showEpisodes ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
            onClick={ontoggleEpisodes}
          >
            EP {currentEpisodeNum}
          </button>
        ) : null}
      </div>
    </div>
  )
}
