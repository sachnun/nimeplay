'use client'

import { useEffect, useRef } from 'react'

const ROOT_MARGIN = '400% 0px'
const DISTANCE_FACTOR = 5

export function useInfiniteScroll(onLoadMore: () => void, canLoadMore: boolean) {
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const loadMoreRef = useRef(onLoadMore)
  const canLoadMoreRef = useRef(canLoadMore)
  const visibleRef = useRef(false)

  useEffect(() => {
    loadMoreRef.current = onLoadMore
    canLoadMoreRef.current = canLoadMore
    if (canLoadMore && visibleRef.current) loadMoreRef.current()
  }, [onLoadMore, canLoadMore])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return
    const observer = new IntersectionObserver(
      entries => {
        visibleRef.current = entries.some(entry => entry.isIntersecting)
        if (visibleRef.current && canLoadMoreRef.current) loadMoreRef.current()
      },
      { rootMargin: ROOT_MARGIN },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let frame = 0
    const check = () => {
      frame = 0
      const sentinel = sentinelRef.current
      if (!sentinel || !canLoadMoreRef.current) return
      if (sentinel.getBoundingClientRect().top <= window.innerHeight * DISTANCE_FACTOR) loadMoreRef.current()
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
  }, [])

  return sentinelRef
}
