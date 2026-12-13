'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useIntersectionObserver } from 'usehooks-ts'

const ROOT_MARGIN = '400% 0px'

export function useInfiniteScroll(onLoadMore: () => void, canLoadMore: boolean) {
  const loadMoreRef = useRef(onLoadMore)
  const canLoadMoreRef = useRef(canLoadMore)
  const pendingRef = useRef(false)
  const { ref, isIntersecting } = useIntersectionObserver({ rootMargin: ROOT_MARGIN })

  const request = useCallback(() => {
    if (pendingRef.current || !canLoadMoreRef.current) return
    pendingRef.current = true
    loadMoreRef.current()
  }, [])

  useEffect(() => {
    loadMoreRef.current = onLoadMore
    canLoadMoreRef.current = canLoadMore
    if (!canLoadMore) pendingRef.current = false
    else if (isIntersecting) request()
  }, [onLoadMore, canLoadMore, isIntersecting, request])

  return ref
}
