'use client'

import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { fetchAnimeDetail } from '#lib/api'
import { ANIME_SHEET_DETAIL_RE, isAnimeSheetDevice, isSheetPath, readSheetId, sheetHistoryState } from '#lib/anime-sheet'
import { AnimeDetailContent } from './AnimeDetailContent'
import { AnimeDetailSheet } from './AnimeDetailSheet'

export function AnimeSheetHost({ children }: { children: ReactNode }) {
  const [malId, setMalId] = useState(() => readSheetId(typeof window === 'undefined' ? null : window.history.state))

  const { data: anime } = useQuery({
    queryKey: ['anime-detail', malId],
    queryFn: () => fetchAnimeDetail(malId),
    enabled: malId > 0,
    staleTime: 300_000,
  })

  const close = useCallback(() => {
    if (malId > 0) window.history.back()
  }, [malId])

  useEffect(() => {
    function onPopState(event: PopStateEvent) {
      setMalId(readSheetId(event.state))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!isAnimeSheetDevice()) return
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(target instanceof HTMLAnchorElement)) return
      if (target.target && target.target !== '_self') return
      const url = new URL(target.href, window.location.origin)
      if (url.origin !== window.location.origin) return
      if (malId > 0 && !isSheetPath(malId, url.pathname)) setMalId(0)
      if (!ANIME_SHEET_DETAIL_RE.test(url.pathname)) return
      const id = Number(url.pathname.split('/')[2])
      if (!Number.isInteger(id) || id <= 0) return
      event.preventDefault()
      window.history.pushState(sheetHistoryState(id), '', url.pathname)
      setMalId(id)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [malId])

  return (
    <>
      {children}
      {malId > 0 ? (
        <AnimeDetailSheet malId={malId} thumbnail={anime?.thumbnail} title={anime?.title} onclose={close}>
          {anime ? <AnimeDetailContent anime={anime} hideBack /> : <SheetSkeleton />}
        </AnimeDetailSheet>
      ) : null}
    </>
  )
}

function SheetSkeleton() {
  return (
    <div className="px-4 py-6">
      <div className="flex items-start gap-4">
        <div className="h-44 w-32 shrink-0 rounded-lg bg-white/10 animate-pulse" />
        <div className="flex-1 space-y-3">
          <div className="h-7 w-2/3 rounded bg-white/10 animate-pulse" />
          <div className="h-4 w-1/3 rounded bg-white/10 animate-pulse" />
          <div className="h-4 w-1/2 rounded bg-white/10 animate-pulse" />
        </div>
      </div>
    </div>
  )
}
