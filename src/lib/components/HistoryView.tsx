'use client'

import { X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { fetchSummaries } from '#lib/api'
import type { WatchProgress } from '#lib/storage'
import { clearAllProgress, getContinueWatching, removeAnimeProgress } from '#lib/storage'
import { pullProgress } from '#lib/progress-sync'
import { AnimePosterCard } from './AnimePosterCard'
import { FocusChip } from './FocusChip'

interface HistoryItem extends WatchProgress {
  title: string
  thumbnail: string
}

export function HistoryView() {
  const router = useRouter()
  const [items, setItems] = useState<HistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [clearing, setClearing] = useState(false)

  const loadHistory = useCallback(async () => {
    setLoading(true)
    try {
      await pullProgress()
      const progressList = await getContinueWatching()
      if (progressList.length === 0) {
        setItems([])
        router.replace('/')
        return
      }
      const summaries = await fetchSummaries(progressList.map(entry => entry.malId)).catch(() => [])
      const summaryById = new Map(summaries.map(summary => [summary.malId, summary]))
      setItems(
        progressList
          .flatMap(entry => {
            const summary = summaryById.get(entry.malId)
            return summary ? [{ ...entry, title: summary.title, thumbnail: summary.thumbnail }] : []
          })
          .toSorted((a, b) => b.updatedAt - a.updatedAt),
      )
    } finally {
      setLoading(false)
    }
  }, [router])

  async function removeItem(malId: number) {
    await removeAnimeProgress(malId)
    setItems(current => current.filter(item => item.malId !== malId))
    if ((await getContinueWatching()).length === 0) router.replace('/')
  }

  async function clearHistory() {
    if (clearing || items.length === 0) return
    setClearing(true)
    try {
      await clearAllProgress()
      setItems([])
      router.replace('/')
    } finally {
      setClearing(false)
    }
  }

  function progressPct(item: HistoryItem): number {
    if (!item.duration || item.duration <= 0) return 0
    return Math.min((item.currentTime / item.duration) * 100, 100)
  }

  useEffect(() => {
    const timer = setTimeout(() => void loadHistory(), 0)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void loadHistory()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [loadHistory])

  return (
    <div className="px-6 py-8">
      <div className="flex items-center gap-2 mb-6">
        <FocusChip
          focusKey="history-back"
          href="/"
          title="Kembali"
          aria-label="Kembali"
          className="gloss px-3 py-1.5 rounded-full bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors shrink-0 flex items-center"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" />
          </svg>
        </FocusChip>
        <h1 className="text-lg font-semibold tracking-[-0.01em] text-zinc-100">History</h1>
        <div className="flex-1" />
        <FocusChip
          focusKey="history-clear"
          className="gloss px-3 py-1.5 rounded-full text-xs font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default"
          onClick={() => {
            if (!clearing && !loading && items.length > 0) void clearHistory()
          }}
        >
          {clearing ? 'Clearing...' : 'Clear'}
        </FocusChip>
      </div>

      {items.length > 0 ? (
        <div className="anime-grid">
          {items.map(item => (
            <AnimePosterCard
              key={item.malId}
              focusId={`history-${item.malId}`}
              to={`/anime/${item.malId}`}
              thumbnail={item.thumbnail}
              title={item.title}
              subtitle={`Lanjutkan EP ${item.episodeNumber}`}
              resumeTo={`/anime/${item.malId}/${item.episodeNumber}`}
              progressPct={progressPct(item)}
              fullRounded
              overlay={
                <button
                  type="button"
                  title="Hapus dari history"
                  aria-label="Hapus dari history"
                  className="gloss absolute top-2 left-2 p-1.5 rounded-full bg-black/60 text-zinc-300 hover:text-white hover:bg-black/80 transition-colors cursor-pointer opacity-0 pointer-coarse:opacity-100 group-hover:opacity-100 focus:opacity-100"
                  onClick={event => {
                    event.stopPropagation()
                    event.preventDefault()
                    void removeItem(item.malId)
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
