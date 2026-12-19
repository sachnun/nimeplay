'use client'

import { autoUpdate, flip, offset, shift, useDismiss, useFloating, useInteractions } from '@floating-ui/react'
import { History, LogOut, Menu, Search, User } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ScrollContainer from 'react-indiana-drag-scroll'
import {
  type ComponentProps,
  type ComponentType,
  type ElementType,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { Genre } from '@/shared/types'
import { authClient } from '@/shared/auth'
import { useProgressMap, useProgressReady } from '@/shared/progress-map'
import { clearProgressOwner, setProgressUser } from '@/shared/progress-sync'
import { clearAllProgress } from '@/shared/storage'

interface GenreFilterProps {
  genres: Genre[]
  selectedGenre: Genre | null
  forYou: boolean
  onsearch: () => void
}

type DragScrollProps = ComponentProps<'div'> & {
  innerRef?: RefObject<HTMLDivElement | null>
  component?: ElementType
  horizontal?: boolean
  vertical?: boolean
  activationDistance?: number
  hideScrollbars?: boolean
}

const DragScroll = ScrollContainer as unknown as ComponentType<DragScrollProps>

function ScrollRow({ ref, ...props }: ComponentProps<'div'>) {
  return <div ref={ref} {...props} data-genre-scroll role="presentation" />
}

export function GenreFilter({ genres, selectedGenre, forYou, onsearch }: GenreFilterProps) {
  const router = useRouter()
  const { data: session } = authClient.useSession()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [hasMoreLeft, setHasMoreLeft] = useState(false)
  const progressReady = useProgressReady()
  const hasHistory = useProgressMap().size > 0
  const { refs: floating, floatingStyles, context, isPositioned } = useFloating({
    open: menuOpen,
    onOpenChange: setMenuOpen,
    placement: 'bottom-start',
    strategy: 'fixed',
    transform: false,
    middleware: [offset(8), flip({ padding: 8 }), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  })
  const dismiss = useDismiss(context)
  const { getFloatingProps } = useInteractions([dismiss])

  const toggleMenu = useCallback(() => setMenuOpen(open => !open), [])

  const updateOverflow = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setHasMoreLeft(el.scrollLeft > 1)
  }, [])

  const centerSelected = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current
    if (!el) return
    const active = el.querySelector<HTMLElement>('[data-active="true"]')
    if (!active) return
    const elRect = el.getBoundingClientRect()
    const activeRect = active.getBoundingClientRect()
    const left = el.scrollLeft + (activeRect.left - elRect.left) - (el.clientWidth - activeRect.width) / 2
    const max = el.scrollWidth - el.clientWidth
    el.scrollTo({ left: Math.max(0, Math.min(max, left)), behavior })
  }, [])

  useEffect(() => {
    if (!selectedGenre || !progressReady) return
    const frame = requestAnimationFrame(() => centerSelected())
    return () => cancelAnimationFrame(frame)
  }, [centerSelected, progressReady, selectedGenre])

  useLayoutEffect(() => {
    if (progressReady || hasHistory) centerSelected('auto')
    updateOverflow()
  }, [centerSelected, hasHistory, progressReady, updateOverflow])

  useEffect(() => {
    if (genres.length === 0) return
    const frame = requestAnimationFrame(updateOverflow)
    return () => cancelAnimationFrame(frame)
  }, [genres.length, updateOverflow])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    function onWheel(event: WheelEvent) {
      const node = scrollRef.current
      if (!node) return
      const max = node.scrollWidth - node.clientWidth
      if (max <= 0) return
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      if (delta === 0) return
      event.preventDefault()
      node.scrollLeft = Math.min(max, Math.max(0, node.scrollLeft + delta))
    }

    function onVisibility() {
      updateOverflow()
    }

    el.addEventListener('scroll', updateOverflow)
    el.addEventListener('wheel', onWheel, { passive: false })
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('resize', updateOverflow)
    const observer = new ResizeObserver(updateOverflow)
    observer.observe(el)
    requestAnimationFrame(() => {
      centerSelected('auto')
      updateOverflow()
    })

    return () => {
      el.removeEventListener('scroll', updateOverflow)
      el.removeEventListener('wheel', onWheel)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('resize', updateOverflow)
      observer.disconnect()
    }
  }, [centerSelected, updateOverflow])

  return (
    <div className="sticky top-0 z-40 -mx-4 sm:-mx-6 px-4 sm:px-6 pt-2 pb-2 mb-4 select-none bg-background">
      <DragScroll
        innerRef={scrollRef}
        component={ScrollRow}
        horizontal
        vertical={false}
        activationDistance={4}
        hideScrollbars={false}
        className="flex gap-2 overflow-x-auto -my-1.5 py-1.5 -ml-1.5 pl-1.5 pr-12 [scroll-padding-inline:2.5rem] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [-webkit-overflow-scrolling:touch]"
      >
        <button
          ref={node => floating.setReference(node)}
          type="button"
          className={`chip shrink-0 cursor-pointer flex items-center justify-center ${
            menuOpen
              ? 'gloss bg-zinc-600 text-zinc-50'
              : 'gloss bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100'
          }`}
          title="Menu"
          aria-label="Menu"
          aria-haspopup="true"
          aria-expanded={menuOpen}
          onClick={toggleMenu}
        >
          <Menu className="w-3.5 h-3.5" strokeWidth={2.5} />
        </button>

        {!progressReady ? (
          <>
            <span
              data-history-skeleton
              aria-hidden="true"
              className="shrink-0 flex items-center px-3 py-1.5 rounded-full bg-white/10 animate-pulse text-transparent"
            >
              <History className="w-3.5 h-3.5" />
            </span>
            <span
              data-history-skeleton
              aria-hidden="true"
              className="chip shrink-0 bg-white/10 animate-pulse text-transparent"
            >
              For You
            </span>
          </>
        ) : hasHistory ? (
          <>
            <Link
              href="/history"
              prefetch={false}
              title="History"
              aria-label="History"
              draggable="false"
              className="gloss px-3 py-1.5 rounded-full bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors shrink-0 flex items-center [-webkit-user-drag:none]"
            >
              <History className="w-3.5 h-3.5" />
            </Link>
            <Link
              href={forYou ? '/' : '/for-you'}
              prefetch={false}
              draggable="false"
              data-active={forYou ? 'true' : undefined}
              aria-current={forYou ? 'page' : undefined}
              className={`chip whitespace-nowrap shrink-0 cursor-pointer [-webkit-user-drag:none] ${
                forYou
                  ? 'gloss bg-zinc-600 text-zinc-50'
                  : 'gloss bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100'
              }`}
            >
              For You
            </Link>
          </>
        ) : null}

        {genres.map(genre => {
          const active = selectedGenre?.slug === genre.slug
          return (
            <Link
              key={genre.slug}
              href={active ? '/' : `/${genre.slug}`}
              prefetch={false}
              draggable="false"
              data-active={active ? 'true' : undefined}
              aria-current={active ? 'true' : undefined}
              className={`chip whitespace-nowrap shrink-0 cursor-pointer [-webkit-user-drag:none] ${
                active
                  ? 'gloss bg-zinc-600 text-zinc-50'
                  : 'gloss bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100'
              }`}
            >
              {genre.name}
            </Link>
          )
        })}
      </DragScroll>

      <div
        data-genre-left-shadow
        suppressHydrationWarning
        className={`pointer-events-none absolute inset-y-0 left-0 w-14 sm:w-24 bg-gradient-to-r from-background from-30% to-transparent transition-opacity duration-200 motion-reduce:transition-none ${
          hasMoreLeft ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-y-0 right-0 w-14 sm:w-24 bg-gradient-to-l from-background from-30% to-transparent"
        aria-hidden="true"
      />

      {menuOpen ? (
        <div
          ref={node => floating.setFloating(node)}
          className={`w-40 bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl p-2 z-50 origin-top-left ${
            isPositioned ? 'animate-[fadeIn_120ms_ease-out]' : 'invisible'
          }`}
          style={floatingStyles}
          role="presentation"
          {...getFloatingProps()}
          onClick={() => setMenuOpen(false)}
        >
          <button type="button" className="menu-item cursor-pointer" onClick={onsearch}>
            <Search className="w-4 h-4" />
            Search
          </button>
          {session?.user ? (
            <button
              type="button"
              className="menu-item cursor-pointer"
              onClick={async () => {
                await authClient.signOut()
                await setProgressUser(null)
                await clearAllProgress()
                clearProgressOwner()
                router.refresh()
              }}
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              className="menu-item cursor-pointer"
              onClick={async () => {
                await authClient.signIn.social({
                  provider: 'google',
                  callbackURL: window.location.pathname + window.location.search,
                })
              }}
            >
              <User className="w-4 h-4" />
              Sign In
            </button>
          )}
          {session?.user ? (
            <div className="mt-1 truncate border-t border-zinc-800 px-3 pt-2 pb-1 text-xs text-zinc-500">
              {session.user.name || session.user.email}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
