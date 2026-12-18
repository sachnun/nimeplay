'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { isBackShortcut } from '@/shared/keyboard'
import { handleSpatialNavigation, trackFocus } from '@/shared/spatial-navigation'

export function SpatialNavigation() {
  const router = useRouter()
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (isBackShortcut(event)) {
        event.preventDefault()
        router.back()
        return
      }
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
  }, [router])

  return null
}
