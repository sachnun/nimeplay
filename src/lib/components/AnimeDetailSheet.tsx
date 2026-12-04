'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { Drawer } from 'vaul'
import { forgetScroll } from '#lib/scroll-memory'
import { useScrollMemory } from '#lib/use-scroll-memory'

interface AnimeDetailSheetProps {
  malId: number
  thumbnail?: string
  title?: string
  onclose?: () => void
  children: ReactNode
}

export function AnimeDetailSheet({ malId, thumbnail, title, onclose, children }: AnimeDetailSheetProps) {
  const router = useRouter()
  const scrollKey = `sheet:${malId}`
  const setContentScroll = useScrollMemory<HTMLDivElement>(scrollKey)

  useEffect(() => {
    const detailPath = `/anime/${malId}`
    return () => {
      const path = window.location.pathname
      if (path !== detailPath && !path.startsWith(`${detailPath}/`)) forgetScroll(scrollKey)
    }
  }, [malId, scrollKey])

  function close() {
    if (onclose) onclose()
    else router.back()
  }

  return (
    <Drawer.Root open onOpenChange={open => !open && close()} dismissible>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Drawer.Content
          aria-describedby={undefined}
          data-spatial-scope
          className="fixed inset-x-0 bottom-0 z-50 flex h-[80vh] flex-col rounded-t-2xl bg-background shadow-2xl shadow-black/70 overflow-hidden outline-none"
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
                className="object-cover blur-xl opacity-15 pointer-events-none transform-gpu [contain:strict]"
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
