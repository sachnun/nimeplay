'use client'

import { useCallback, useEffect, useRef } from 'react'
import { useIntersectionObserver } from 'usehooks-ts'

const ROOT_MARGIN = '300px 0px'

export function useInfiniteScroll(onLoadMore: () => void, canLoadMore: boolean) {
  const loadMoreRef = useRef(onLoadMore)
  const canLoadMoreRef = useRef(canLoadMore)
  const armedRef = useRef(false)
  const { ref, isIntersecting } = useIntersectionObserver({ rootMargin: ROOT_MARGIN })

  const request = useCallback(() => {
    if (!armedRef.current || !canLoadMoreRef.current) return
    armedRef.current = false
    loadMoreRef.current()
  }, [])

  useEffect(() => {
    loadMoreRef.current = onLoadMore
    canLoadMoreRef.current = canLoadMore
    if (!isIntersecting) armedRef.current = true
    else if (canLoadMore) request()
  }, [onLoadMore, canLoadMore, isIntersecting, request])

  return ref
}
