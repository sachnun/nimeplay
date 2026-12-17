'use client'

import { animePath, episodePath } from '@/shared/navigation'
import { ChevronLeft, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { fetchSummaries } from '@/shared/api'
import type { WatchProgress } from '@/shared/storage'
import { clearAllProgress, getContinueWatching, removeAnimeProgress } from '@/shared/storage'
import { pullProgress } from '@/shared/progress-sync'
import { useHideOnScroll } from '@/hooks/use-hide-on-scroll'
import { AnimePosterCard } from '@/components/anime/AnimePosterCard'

interface HistoryItem extends WatchProgress {
  title: string
  thumbnail: string
}

const CLEAR_CONFIRM_TIMEOUT_MS = 3000

export function HistoryView() {
  const router = useRouter()
  const stickyRef = useHideOnScroll<HTMLDivElement>()
  const [items, setItems] = useState<HistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [clearing, setClearing] = useState(false)
  const [confirmingClear, setConfirmingClear] = useState(false)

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

  function goBack() {
    router.back()
  }

  async function removeItem(malId: number) {
    await removeAnimeProgress(malId)
    setItems(current => current.filter(item => item.malId !== malId))
    if ((await getContinueWatching()).length === 0) router.replace('/')
  }

  async function clearHistory() {
    if (clearing || items.length === 0) return
    if (!confirmingClear) {
      setConfirmingClear(true)
      return
    }
    setConfirmingClear(false)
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

  useEffect(() => {
    if (!confirmingClear) return
    const timer = setTimeout(() => setConfirmingClear(false), CLEAR_CONFIRM_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [confirmingClear])

  return (
    <div className="px-4 sm:px-6 pt-6 pb-8">
      <div
        ref={stickyRef}
        className="sticky top-0 z-40 -mx-4 sm:-mx-6 px-4 sm:px-6 pt-2 pb-2 mb-4 flex items-center gap-2 bg-background"
      >
        <button
          type="button"
          title="Kembali"
          aria-label="Back"
          className="gloss px-3 py-1.5 rounded-full bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors shrink-0 flex items-center cursor-pointer"
          onClick={goBack}
        >
          <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2.5} />
        </button>
        <h1 className="text-lg font-semibold tracking-[-0.01em] text-zinc-100">History</h1>
        <div className="flex-1" />
        <button
          type="button"
          disabled={clearing || loading || items.length === 0}
          className={`gloss px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
            confirmingClear
              ? 'bg-red-900/70 text-red-300 hover:bg-red-900 hover:text-red-200'
              : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100'
          }`}
          onClick={() => void clearHistory()}
        >
          Clear
        </button>
      </div>

      {items.length > 0 ? (
        <div className="anime-grid" data-spatial-content>
          {items.map(item => (
            <AnimePosterCard
              key={item.malId}
              to={animePath(item.malId)}
              thumbnail={item.thumbnail}
              title={item.title}
              subtitle={`Lanjutkan EP ${item.episodeNumber}`}
              resumeTo={episodePath(item.malId, item.episodeNumber)}
              progressPct={progressPct(item)}
              fullRounded
              overlay={
                <button
                  type="button"
                  title="Hapus dari history"
                  aria-label="Remove from history"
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
