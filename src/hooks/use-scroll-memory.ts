'use client'

import { useCallback, useRef } from 'react'
import { readScroll, writeScroll } from '@/hooks/scroll-memory'

export function useScrollMemory<T extends HTMLElement>(key: string) {
  const cleanupRef = useRef<(() => void) | null>(null)

  return useCallback(
    (node: T | null) => {
      cleanupRef.current?.()
      cleanupRef.current = null
      if (!node) return
      const saved = readScroll(key)
      if (saved !== undefined) node.scrollTop = saved
      const onScroll = () => writeScroll(key, node.scrollTop)
      node.addEventListener('scroll', onScroll, { passive: true })
      cleanupRef.current = () => node.removeEventListener('scroll', onScroll)
    },
    [key],
  )
}
