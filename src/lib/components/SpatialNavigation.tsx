'use client'

import { setFocus } from '@noriginmedia/norigin-spatial-navigation'
import { useEffect } from 'react'
import { initSpatialNavigation } from '#lib/focus-target'

export function SpatialNavigation() {
  useEffect(() => {
    initSpatialNavigation()
  }, [])

  useEffect(() => {
    function syncFromDom(event: FocusEvent) {
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      const key = target.closest<HTMLElement>('[data-focus-key]')?.dataset.focusKey
      if (key) setFocus(key)
    }
    document.addEventListener('focusin', syncFromDom)
    return () => document.removeEventListener('focusin', syncFromDom)
  }, [])

  return null
}
