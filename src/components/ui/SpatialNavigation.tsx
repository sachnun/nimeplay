'use client'

import { useEffect } from 'react'
import { handleSpatialNavigation, trackFocus } from '@/shared/spatial-navigation'

export function SpatialNavigation() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      handleSpatialNavigation(event)
    }
    function onFocusIn(event: FocusEvent) {
      trackFocus(event.target)
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [])

  return null
}
