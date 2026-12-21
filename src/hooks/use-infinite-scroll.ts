'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const ROOT_MARGIN_PX = 300

function isWithinRootMargin(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return false
  return (
    rect.right >= 0 &&
    rect.left <= window.innerWidth &&
    rect.bottom >= -ROOT_MARGIN_PX &&
    rect.top <= window.innerHeight + ROOT_MARGIN_PX
  )
}

export function useInfiniteScroll(onLoadMore: () => void, canLoadMore: boolean) {
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null)
  const loadMoreRef = useRef(onLoadMore)
  const canLoadMoreRef = useRef(canLoadMore)
  const requestedRef = useRef(false)

  useEffect(() => {
    loadMoreRef.current = onLoadMore
    canLoadMoreRef.current = canLoadMore
  })

  const requestIfVisible = useCallback((node: HTMLDivElement | null) => {
    if (!node || requestedRef.current || !canLoadMoreRef.current) return
    if (!isWithinRootMargin(node)) return
    requestedRef.current = true
    loadMoreRef.current()
  }, [])

  const sentinelRef = useCallback((node: HTMLDivElement | null) => {
    setSentinel(node)
  }, [])

  useEffect(() => {
    if (!sentinel) return
    const request = () => requestIfVisible(sentinel)
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    if (!('IntersectionObserver' in window)) {
      request()
      return () => {
        window.removeEventListener('scroll', request)
        window.removeEventListener('resize', request)
      }
    }
    const observer = new IntersectionObserver(
      entries => {
        const entry = entries[entries.length - 1]
        if (!entry) return
        if (entry.isIntersecting) requestIfVisible(sentinel)
        else requestedRef.current = false
      },
      { rootMargin: `${ROOT_MARGIN_PX}px 0px` },
    )
    observer.observe(sentinel)
    request()
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      requestedRef.current = false
    }
  }, [requestIfVisible, sentinel])

  useEffect(() => {
    requestedRef.current = false
    if (!canLoadMore || !sentinel) return
    requestIfVisible(sentinel)
  }, [canLoadMore, requestIfVisible, sentinel])

  return sentinelRef
}
