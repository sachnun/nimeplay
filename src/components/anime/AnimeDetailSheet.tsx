'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type AnimationEvent, type ReactNode } from 'react'
import { Drawer } from 'vaul'
import { forgetScroll } from '@/hooks/scroll-memory'
import { SITE_NAME } from '@/shared/site'
import { restoreFocus } from '@/shared/spatial-navigation'
import { useScrollMemory } from '@/hooks/use-scroll-memory'

const CLOSE_FALLBACK_MS = 600

interface AnimeDetailSheetProps {
  malId: number
  thumbnail?: string
  title?: string
  children: ReactNode
}

export function AnimeDetailSheet({ malId, thumbnail, title, children }: AnimeDetailSheetProps) {
  const router = useRouter()
  const [open, setOpen] = useState(true)
  const closePendingRef = useRef(false)
  const scrollKey = `sheet:${malId}`
  const setContentScroll = useScrollMemory<HTMLDivElement>(scrollKey)

  const restoreTitleRef = useRef<string | null>(null)

  useEffect(() => {
    if (!title) return
    restoreTitleRef.current ??= document.title
    const nextTitle = `${title} - ${SITE_NAME}`
    document.title = nextTitle
    return () => {
      if (document.title === nextTitle && restoreTitleRef.current !== null) {
        document.title = restoreTitleRef.current
      }
    }
  }, [title])

  const finishClose = useCallback(() => {
    if (!closePendingRef.current) return
    closePendingRef.current = false
    router.back()
  }, [router])

  useEffect(() => {
    const detailPath = `/anime/${malId}`
    return () => {
      const path = window.location.pathname
      if (path !== detailPath && !path.startsWith(`${detailPath}/`)) {
        forgetScroll(scrollKey)
        restoreFocus()
      }
    }
  }, [malId, scrollKey])

  useEffect(() => {
    if (open) return
    const timer = window.setTimeout(finishClose, CLOSE_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [open, finishClose])

  function close() {
    if (closePendingRef.current) return
    closePendingRef.current = true
    setOpen(false)
  }

  function handleAnimationEnd(event: AnimationEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    if (event.currentTarget.dataset.state !== 'closed') return
    finishClose()
  }

  return (
    <Drawer.Root open={open} onOpenChange={next => !next && close()} dismissible>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Drawer.Content
          aria-describedby={undefined}
          data-spatial-scope
          onAnimationEnd={handleAnimationEnd}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[80vh] w-full max-w-5xl flex-col rounded-t-2xl bg-background shadow-2xl shadow-black/70 overflow-hidden outline-none"
        >
          <Drawer.Title className="sr-only">{title ?? 'Anime detail'}</Drawer.Title>
          <div className="relative shrink-0 flex justify-center pt-3 pb-2">
            {thumbnail ? (
              <Image
                src={thumbnail}
                alt=""
                aria-hidden="true"
                fill
                sizes="100vw"
                className="object-cover blur-xl opacity-15 pointer-events-none transform-gpu will-change-transform [contain:strict]"
              />
            ) : null}
            <div className="relative w-10 h-1.5 rounded-full bg-zinc-600" />
          </div>
          <div
            ref={setContentScroll}
            className="flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
