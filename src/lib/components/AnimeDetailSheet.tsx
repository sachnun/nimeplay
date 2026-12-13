'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { Drawer } from 'vaul'
import { FocusScope, restorePageFocus, useFocusTarget, useMountFocus } from '#lib/focus-target'
import { forgetScroll } from '#lib/scroll-memory'
import { useScrollMemory } from '#lib/use-scroll-memory'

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
  const sheetFocusKey = `sheet-${malId}`
  const { ref: sheetRef, focusSelf } = useFocusTarget({
    focusKey: sheetFocusKey,
    isFocusBoundary: true,
    saveLastFocusedChild: true,
  })

  useMountFocus(focusSelf, true, 80)

  useEffect(() => {
    const detailPath = `/anime/${malId}`
    return () => {
      const path = window.location.pathname
      if (path !== detailPath && !path.startsWith(`${detailPath}/`)) {
        forgetScroll(scrollKey)
        restorePageFocus()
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
          ref={sheetRef}
          aria-describedby={undefined}
          data-spatial-scope
          data-focus-key={sheetFocusKey}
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
                className="object-cover blur-xl opacity-15 pointer-events-none transform-gpu [contain:strict]"
              />
            ) : null}
            <div className="relative w-10 h-1.5 rounded-full bg-zinc-600" />
          </div>
          <div
            ref={setContentScroll}
            className="flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <FocusScope focusKey={sheetFocusKey}>{children}</FocusScope>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
