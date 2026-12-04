'use client'

import { useEffect } from 'react'
import { handleSpatialNavigation } from '#lib/spatial-navigation'

export function SpatialNavigation() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      handleSpatialNavigation(event)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return null
}
