'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import type { AnimeDetail } from '#lib/types'
import { useMediaQuery } from '#lib/use-media-query'
import { AnimeDetailContent } from './AnimeDetailContent'
import { AnimeDetailSheet } from './AnimeDetailSheet'

export function AnimeDetailModal({ anime }: { anime: AnimeDetail }) {
  const router = useRouter()
  const isMobile = useMediaQuery('(max-width: 767px)', true)

  useEffect(() => {
    if (isMobile) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') router.back()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isMobile, router])

  if (isMobile) {
    return (
      <AnimeDetailSheet malId={anime.malId} thumbnail={anime.thumbnail} title={anime.title}>
        <AnimeDetailContent anime={anime} hideBack />
      </AnimeDetailSheet>
    )
  }

  return (
    <div className="fixed inset-0 z-50 grid min-h-dvh overflow-y-auto overscroll-contain bg-background">
      <AnimeDetailContent anime={anime} />
    </div>
  )
}
