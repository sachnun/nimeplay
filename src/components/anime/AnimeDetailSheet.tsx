'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { Drawer } from 'vaul'
import { forgetScroll } from '@/hooks/scroll-memory'
import { restoreFocus } from '@/shared/spatial-navigation'
import { useScrollMemory } from '@/hooks/use-scroll-memory'

interface AnimeDetailSheetProps {
  malId: number
  thumbnail?: string
  title?: string
  children: ReactNode
}

export function AnimeDetailSheet({ malId, thumbnail, title, children }: AnimeDetailSheetProps) {
  const router = useRouter()
  const scrollKey = `sheet:${malId}`
  const setContentScroll = useScrollMemory<HTMLDivElement>(scrollKey)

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

  function close() {
    router.back()
  }

  return (
    <Drawer.Root open onOpenChange={open => !open && close()} dismissible>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Drawer.Content
          aria-describedby={undefined}
          data-spatial-scope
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
