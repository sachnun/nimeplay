'use client'

import { useSyncExternalStore } from 'react'
import { canNavigateBack } from '@/shared/navigation'

function subscribe(): () => void {
  return () => {}
}

function getSnapshot(): boolean {
  return canNavigateBack(window)
}

function getServerSnapshot(): boolean {
  return true
}

export function useCanNavigateBack(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
