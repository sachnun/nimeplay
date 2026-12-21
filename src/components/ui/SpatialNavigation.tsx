'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { isBackShortcut } from '@/shared/keyboard'
import { handleSpatialNavigation, trackFocus } from '@/shared/spatial-navigation'

export function SpatialNavigation() {
  const router = useRouter()
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!isBackShortcut(event)) {
        handleSpatialNavigation(event)
        return
      }
      event.preventDefault()
      router.back()
    }
    function handleFocusIn(event: FocusEvent) {
      trackFocus(event.target)
    }
    window.addEventListener('keydown', handleKeyDown)
    document.addEventListener('focusin', handleFocusIn)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('focusin', handleFocusIn)
    }
  }, [router])

  return null
}
