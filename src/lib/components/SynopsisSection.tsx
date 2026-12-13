'use client'

import { useEffect, useRef, useState } from 'react'
import { useFocusTarget } from '#lib/focus-target'

export function SynopsisSection({ synopsis }: { synopsis?: string }) {
  const [expanded, setExpanded] = useState(false)
  const [clamped, setClamped] = useState(false)
  const textRef = useRef<HTMLDivElement | null>(null)
  const text = synopsis ?? ''

  useEffect(() => {
    if (expanded || !text || typeof window === 'undefined') return
    const frame = requestAnimationFrame(() => {
      const el = textRef.current
      if (el) setClamped(el.scrollHeight > el.clientHeight)
    })
    return () => cancelAnimationFrame(frame)
  }, [text, expanded])

  if (!synopsis?.trim()) return null

  return (
    <section>
      <div className="flex items-center gap-3 mb-3">
        <h2 className="section-heading [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
          Sinopsis
        </h2>
      </div>
      <div>
        <div
          ref={textRef}
          className={`block w-full text-left text-sm text-zinc-300 leading-relaxed whitespace-pre-line [text-shadow:0_1px_4px_rgba(0,0,0,0.6)] ${
            !expanded ? 'line-clamp-4 lg:line-clamp-none' : ''
          } ${clamped && !expanded ? 'cursor-pointer' : 'cursor-default'}`}
          onClick={() => clamped && !expanded && setExpanded(true)}
        >
          {text}
        </div>
        {clamped && !expanded ? <ReadMoreButton onExpand={() => setExpanded(true)} /> : null}
      </div>
    </section>
  )
}

function ReadMoreButton({ onExpand }: { onExpand: () => void }) {
  const { ref, focused } = useFocusTarget({ focusKey: 'synopsis-read-more', onEnterPress: onExpand })
  return (
    <button
      ref={ref}
      type="button"
      data-focus-key="synopsis-read-more"
      className={`lg:hidden mt-1 text-xs text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer ${focused ? 'text-zinc-200' : ''}`}
      onClick={onExpand}
    >
      Read more
    </button>
  )
}
