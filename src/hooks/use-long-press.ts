'use client'

import type { MouseEvent, PointerEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { LongPressDetector } from '@/shared/long-press'
import { EPISODE_WATCH_HOLD_MS } from '@/shared/progress'

export function useLongPress(onLongPress: () => void, onClick?: (event: MouseEvent<HTMLElement>) => void) {
  const pointerTypeRef = useRef('')
  const [detector] = useState(
    () =>
      new LongPressDetector({
        duration: EPISODE_WATCH_HOLD_MS,
        onTrigger: () => {},
      }),
  )

  useEffect(() => {
    detector.setTrigger(onLongPress)
  }, [detector, onLongPress])

  useEffect(() => () => detector.dispose(), [detector])

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    pointerTypeRef.current = event.pointerType
    if (event.pointerType === 'mouse' && event.button !== 0) return
    detector.start(event.clientX, event.clientY)
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    detector.move(event.clientX, event.clientY)
  }

  function onPointerUp() {
    detector.release()
  }

  function onPointerCancel() {
    detector.cancel()
  }

  function onPointerLeave() {
    detector.cancel()
  }

  function onContextMenu(event: MouseEvent<HTMLElement>) {
    if (pointerTypeRef.current === 'touch' || pointerTypeRef.current === 'pen') event.preventDefault()
  }

  function handleClick(event: MouseEvent<HTMLElement>) {
    if (detector.consumeClick()) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    onClick?.(event)
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
    onContextMenu,
    onClick: handleClick,
  }
}
