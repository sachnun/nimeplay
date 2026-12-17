'use client'

import { autoUpdate, flip, offset, shift, useDismiss, useFloating, useInteractions } from '@floating-ui/react'
import { BookOpen, ExternalLink, History, LogOut, Menu, Search, User } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Genre } from '@/shared/types'
import { useDraggable } from 'react-use-draggable-scroll'
import { useHideOnScroll } from '@/hooks/use-hide-on-scroll'
import { authClient } from '@/shared/auth'
import { useProgressMap } from '@/shared/progress-map'
import { setProgressUser } from '@/shared/progress-sync'
import { clearAllProgress } from '@/shared/storage'

interface GenreFilterProps {
  genres: Genre[]
  selectedGenre: Genre | null
  forYou: boolean
  onsearch: () => void
}

export function GenreFilter({ genres, selectedGenre, forYou, onsearch }: GenreFilterProps) {
  const router = useRouter()
  const { data: session } = authClient.useSession()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const stickyRef = useHideOnScroll<HTMLDivElement>()
  const [menuOpen, setMenuOpen] = useState(false)
  const [hasMoreLeft, setHasMoreLeft] = useState(false)
  const [hasMoreRight, setHasMoreRight] = useState(false)
  const hasHistory = useProgressMap().size > 0
  const { events: dragEvents } = useDraggable(scrollRef as React.MutableRefObject<HTMLElement>, { safeDisplacement: 4 })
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
    setHasMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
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
    if (!selectedGenre) return
    const frame = requestAnimationFrame(() => centerSelected())
    return () => cancelAnimationFrame(frame)
  }, [centerSelected, selectedGenre])

  useLayoutEffect(() => {
    if (hasHistory) centerSelected('auto')
    updateOverflow()
  }, [centerSelected, hasHistory, updateOverflow])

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
      el.removeEventListener('wheel', onWheel)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('resize', updateOverflow)
      observer.disconnect()
    }
  }, [centerSelected, updateOverflow])

  return (
    <div
      ref={stickyRef}
      className="sticky top-0 z-40 -mx-4 sm:-mx-6 px-4 sm:px-6 pt-2 pb-2 mb-4 select-none bg-background"
    >
      <div
        ref={scrollRef}
        data-genre-scroll
        role="presentation"
        className="flex gap-2 overflow-x-auto -ml-1 pl-1 pr-12 [scroll-padding-inline:2.5rem] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [-webkit-overflow-scrolling:touch]"
        onScroll={updateOverflow}
        {...dragEvents}
      >
        <button
          ref={node => floating.setReference(node)}
          type="button"
          className={`chip shrink-0 cursor-pointer flex items-center justify-center ${
            menuOpen
              ? 'gloss-light bg-white text-black'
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

        {hasHistory ? (
          <Link
            href="/history"
            title="History"
            aria-label="History"
            draggable="false"
            className="gloss px-3 py-1.5 rounded-full bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors shrink-0 flex items-center [-webkit-user-drag:none]"
          >
            <History className="w-3.5 h-3.5" />
          </Link>
        ) : null}

        {hasHistory ? (
          <Link
            href={forYou ? '/' : '/for-you'}
            draggable="false"
            data-active={forYou ? 'true' : undefined}
            aria-current={forYou ? 'page' : undefined}
            className={`chip whitespace-nowrap shrink-0 cursor-pointer [-webkit-user-drag:none] ${
              forYou
                ? 'gloss-light bg-white text-black'
                : 'gloss bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100'
            }`}
          >
            For You
          </Link>
        ) : null}

        {genres.map(genre => {
          const active = selectedGenre?.slug === genre.slug
          return (
            <Link
              key={genre.slug}
              href={active ? '/' : `/${genre.slug}`}
              draggable="false"
              data-active={active ? 'true' : undefined}
              aria-current={active ? 'true' : undefined}
              className={`chip whitespace-nowrap shrink-0 cursor-pointer [-webkit-user-drag:none] ${
                active
                  ? 'gloss-light bg-white text-black'
                  : 'gloss bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100'
              }`}
            >
              {genre.name}
            </Link>
          )
        })}
      </div>

      {hasMoreLeft ? (
        <div className="pointer-events-none absolute inset-y-0 -left-1 w-10 bg-gradient-to-r from-background to-transparent" aria-hidden="true" />
      ) : null}
      {hasMoreRight ? (
        <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent" aria-hidden="true" />
      ) : null}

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
          <a href="/docs" target="_blank" rel="noopener noreferrer" className="menu-item">
            <BookOpen className="w-4 h-4" />
            API Docs
            <ExternalLink className="w-3 h-3 ml-auto opacity-50" />
          </a>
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
