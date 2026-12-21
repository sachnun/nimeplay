'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from 'react'
import {
  cardSelector,
  clampScroll,
  clearCatalogAnchor,
  isScrollRestoreEntry,
  normalizeCatalogPath,
  readAnchorFromCardTarget,
  readCatalogAnchor,
  restoredScrollForCard,
  saveCatalogAnchor,
  type CatalogAnchor,
} from '@/shared/catalog-scroll'

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

interface CatalogScrollRestoreOptions {
  pathname: string
  cardCount: number
  hasMore: boolean
  fetching: boolean
  failed: boolean
  active?: boolean
  loadMore: () => void
}

interface CatalogScrollRestoreResult {
  containerRef: RefObject<HTMLDivElement | null>
  onCardClickCapture: (event: ReactMouseEvent<HTMLDivElement>) => void
}

export function useCatalogScrollRestore({
  pathname,
  cardCount,
  hasMore,
  fetching,
  failed,
  active = true,
  loadMore,
}: CatalogScrollRestoreOptions): CatalogScrollRestoreResult {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [anchor, setAnchor] = useState<CatalogAnchor | null>(null)
  const initializedPathRef = useRef<string | null>(null)
  const anchorPathRef = useRef<string | null>(null)
  const requestedCountRef = useRef<number | null>(null)
  const loadMoreRef = useRef(loadMore)
  const stabilizationRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    loadMoreRef.current = loadMore
  })

  const normalizedPath = normalizeCatalogPath(pathname)

  const stopStabilization = useCallback(() => {
    stabilizationRef.current?.()
  }, [])

  useEffect(() => () => stopStabilization(), [stopStabilization])

  const startStabilization = useCallback(
    (card: HTMLElement, restoredAnchor: CatalogAnchor) => {
      stopStabilization()
      const correct = () => {
        if (!card.isConnected) return
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
        const target = restoredScrollForCard(
          restoredAnchor,
          card.getBoundingClientRect().top,
          window.scrollY,
          maxScroll,
        )
        if (Math.abs(window.scrollY - target) > 1) window.scrollTo(0, target)
      }
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(correct)
      observer?.observe(document.documentElement)
      observer?.observe(card)
      const stop = () => {
        observer?.disconnect()
        window.clearTimeout(timer)
        window.removeEventListener('wheel', stop)
        window.removeEventListener('touchstart', stop)
        window.removeEventListener('pointerdown', stop)
        window.removeEventListener('keydown', stop)
        if (stabilizationRef.current === stop) stabilizationRef.current = null
      }
      const timer = window.setTimeout(stop, 1500)
      window.addEventListener('wheel', stop, { passive: true })
      window.addEventListener('touchstart', stop, { passive: true })
      window.addEventListener('pointerdown', stop, { passive: true })
      window.addEventListener('keydown', stop)
      stabilizationRef.current = stop
    },
    [stopStabilization],
  )

  useIsomorphicLayoutEffect(() => {
    if (initializedPathRef.current === normalizedPath) return
    stopStabilization()
    initializedPathRef.current = normalizedPath
    requestedCountRef.current = null
    const saved = readCatalogAnchor(normalizedPath)
    if (!saved || !isScrollRestoreEntry(window.history.state)) {
      if (saved) clearCatalogAnchor(normalizedPath)
      anchorPathRef.current = null
      setAnchor(null)
      return
    }
    anchorPathRef.current = normalizedPath
    setAnchor(saved)
  }, [normalizedPath, stopStabilization])

  useEffect(() => {
    if (!anchor) return
    function cancelRestore() {
      clearCatalogAnchor(normalizedPath)
      anchorPathRef.current = null
      setAnchor(null)
    }
    window.addEventListener('wheel', cancelRestore, { passive: true })
    window.addEventListener('touchstart', cancelRestore, { passive: true })
    window.addEventListener('pointerdown', cancelRestore, { passive: true })
    window.addEventListener('keydown', cancelRestore)
    return () => {
      window.removeEventListener('wheel', cancelRestore)
      window.removeEventListener('touchstart', cancelRestore)
      window.removeEventListener('pointerdown', cancelRestore)
      window.removeEventListener('keydown', cancelRestore)
    }
  }, [anchor, normalizedPath])

  useIsomorphicLayoutEffect(() => {
    if (!anchor || !active || anchorPathRef.current !== normalizedPath) return
    const container = containerRef.current
    if (!container) return
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    const card = container.querySelector<HTMLElement>(cardSelector(anchor.malId))
    if (card) {
      const target = restoredScrollForCard(anchor, card.getBoundingClientRect().top, window.scrollY, maxScroll)
      window.scrollTo(0, target)
      startStabilization(card, anchor)
      clearCatalogAnchor(normalizedPath)
      anchorPathRef.current = null
      setAnchor(null)
      return
    }
    if (!hasMore && !fetching && !failed) {
      clearCatalogAnchor(normalizedPath)
      anchorPathRef.current = null
      setAnchor(null)
      window.scrollTo(0, 0)
      return
    }
    window.scrollTo(0, clampScroll(anchor.scrollY, maxScroll))
  }, [active, anchor, cardCount, failed, fetching, hasMore, normalizedPath, startStabilization])

  useEffect(() => {
    if (!anchor || !active || anchorPathRef.current !== normalizedPath) return
    const container = containerRef.current
    if (container?.querySelector(cardSelector(anchor.malId))) return
    if (fetching || failed) return
    if (!hasMore) return
    if (requestedCountRef.current === cardCount) return
    requestedCountRef.current = cardCount
    loadMoreRef.current()
  }, [active, anchor, cardCount, failed, fetching, hasMore, normalizedPath])

  const onCardClickCapture = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const saved = readAnchorFromCardTarget(event.target)
      if (!saved) return
      saveCatalogAnchor(normalizedPath, saved)
    },
    [normalizedPath],
  )

  return { containerRef, onCardClickCapture }
}
