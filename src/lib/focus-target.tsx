'use client'

import {
  FocusContext,
  doesFocusableExist,
  init,
  setFocus,
  useFocusable,
  type FocusableComponentLayout,
} from '@noriginmedia/norigin-spatial-navigation'
import { useCallback, useEffect, useRef, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'

let initialized = false

export function initSpatialNavigation(): void {
  if (initialized) return
  initialized = true
  init({
    shouldFocusDOMNode: true,
    domNodeFocusOptions: { preventScroll: true },
    distanceCalculationMethod: 'center',
    visualDebug: false,
  })
}

let lastPageFocusKey: string | null = null

interface FocusableOptions {
  focusKey: string
  onEnterPress?: () => void
  onFocus?: (node: HTMLElement | null) => void
  onArrowPress?: (direction: string) => boolean
  focusable?: boolean
  saveLastFocusedChild?: boolean
  isFocusBoundary?: boolean
  trackChildren?: boolean
}

export function useFocusTarget({
  focusKey,
  onEnterPress,
  onFocus,
  onArrowPress,
  focusable = true,
  saveLastFocusedChild,
  isFocusBoundary,
  trackChildren,
}: FocusableOptions) {
  const handler = useRef({ onEnterPress, onFocus, onArrowPress })

  useEffect(() => {
    handler.current = { onEnterPress, onFocus, onArrowPress }
  }, [onEnterPress, onFocus, onArrowPress])

  const { ref, focused, hasFocusedChild, focusSelf } = useFocusable<Record<string, never>, HTMLElement>({
    focusKey,
    focusable,
    saveLastFocusedChild,
    isFocusBoundary,
    trackChildren,
    onEnterPress: () => handler.current.onEnterPress?.(),
    onArrowPress: direction => handler.current.onArrowPress?.(direction) ?? true,
    onFocus: (layout: FocusableComponentLayout) => {
      const node = layout.node ?? null
      if (node && !node.closest('[data-spatial-scope]')) lastPageFocusKey = focusKey
      handler.current.onFocus?.(node)
    },
  })

  const attach = useCallback(
    (node: HTMLElement | null) => {
      ref.current = node as HTMLElement
    },
    [ref],
  )

  return { ref: attach, focused, hasFocusedChild, focusSelf }
}

export function restorePageFocus(): boolean {
  if (!lastPageFocusKey || !doesFocusableExist(lastPageFocusKey)) return false
  void setFocus(lastPageFocusKey)
  return true
}

export function plainClick(event: ReactMouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

export function FocusScope({ focusKey, children }: { focusKey: string; children: ReactNode }) {
  return <FocusContext.Provider value={focusKey}>{children}</FocusContext.Provider>
}

export function useMountFocus(focusSelf: () => void, enabled = true, delay = 50): void {
  useEffect(() => {
    if (!enabled) return
    const timer = setTimeout(() => focusSelf(), delay)
    return () => clearTimeout(timer)
  }, [focusSelf, enabled, delay])
}
