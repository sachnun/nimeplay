'use client'

import { useCallback, useEffect, useRef } from 'react'

const ROOT_MARGIN = '400% 0px'
const DISTANCE_FACTOR = 5

export function useInfiniteScroll(onLoadMore: () => void, canLoadMore: boolean) {
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const loadMoreRef = useRef(onLoadMore)
  const canLoadMoreRef = useRef(canLoadMore)
  const visibleRef = useRef(false)
  const pendingRef = useRef(false)

  const request = useCallback(() => {
    if (pendingRef.current || !canLoadMoreRef.current) return
    pendingRef.current = true
    loadMoreRef.current()
  }, [])

  useEffect(() => {
    loadMoreRef.current = onLoadMore
    canLoadMoreRef.current = canLoadMore
    if (!canLoadMore) pendingRef.current = false
    else if (visibleRef.current) request()
  }, [onLoadMore, canLoadMore, request])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return
    const observer = new IntersectionObserver(
      entries => {
        visibleRef.current = entries.some(entry => entry.isIntersecting)
        if (visibleRef.current) request()
      },
      { rootMargin: ROOT_MARGIN },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [request])

  useEffect(() => {
    let frame = 0
    const check = () => {
      frame = 0
      const sentinel = sentinelRef.current
      if (!sentinel || !canLoadMoreRef.current) return
      if (sentinel.getBoundingClientRect().top <= window.innerHeight * DISTANCE_FACTOR) request()
    }
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(check)
    }
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame !== 0) cancelAnimationFrame(frame)
    }
  }, [request])

  return sentinelRef
}
