'use client'

import { BookOpen, ExternalLink, History, LogOut, Menu, Search, User } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Genre } from '#lib/shared/types'
import { useDraggable } from 'react-use-draggable-scroll'
import { authClient } from '#lib/auth/client'
import { getContinueWatching } from '#lib/storage'

let historyCache: boolean | null = null

interface GenreFilterProps {
  genres: Genre[]
  selectedGenre: Genre | null
  onsearch: () => void
}

export function GenreFilter({ genres, selectedGenre, onsearch }: GenreFilterProps) {
  const router = useRouter()
  const { data: session } = authClient.useSession()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const menuButtonRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuStyle, setMenuStyle] = useState<{ top: string; left: string }>({ top: '0px', left: '0px' })
  const [hasMoreLeft, setHasMoreLeft] = useState(false)
  const [hasMoreRight, setHasMoreRight] = useState(false)
  const [hasHistory, setHasHistory] = useState<boolean | null>(historyCache)
  const knownHistory = hasHistory ?? historyCache
  const { events: dragEvents } = useDraggable(scrollRef as React.MutableRefObject<HTMLElement>, { safeDisplacement: 4 })
  const menuOpenRef = useRef(false)

  const positionMenu = useCallback(() => {
    const button = menuButtonRef.current
    if (!button) return
    const rect = button.getBoundingClientRect()
    const width = menuRef.current?.offsetWidth ?? 160
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
    setMenuStyle({ top: `${rect.bottom + 8}px`, left: `${left}px` })
  }, [])

  const closeMenu = useCallback(() => {
    menuOpenRef.current = false
    setMenuOpen(false)
  }, [])

  const toggleMenu = useCallback(() => {
    if (menuOpenRef.current) {
      closeMenu()
      return
    }
    positionMenu()
    menuOpenRef.current = true
    setMenuOpen(true)
  }, [closeMenu, positionMenu])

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
    if (knownHistory === null) return
    centerSelected('auto')
    updateOverflow()
  }, [centerSelected, knownHistory, updateOverflow])

  useEffect(() => {
    let cancelled = false
    getContinueWatching()
      .then(items => {
        if (cancelled) return
        historyCache = items.length > 0
        setHasHistory(historyCache)
      })
      .catch(() => {
        if (cancelled) return
        historyCache = false
        setHasHistory(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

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
      if (menuOpenRef.current) positionMenu()
    }

    function onClickOutside(event: MouseEvent) {
      const target = event.target as Node
      if (menuRef.current?.contains(target) || menuButtonRef.current?.contains(target)) return
      closeMenu()
    }

    function onVisibility() {
      if (document.visibilityState === 'visible') {
        void getContinueWatching()
          .then(items => {
            historyCache = items.length > 0
            setHasHistory(historyCache)
          })
          .catch(() => {
            historyCache = false
            setHasHistory(false)
          })
      }
      if (menuOpenRef.current) positionMenu()
      updateOverflow()
    }

    function onResize() {
      if (menuOpenRef.current) positionMenu()
      updateOverflow()
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    document.addEventListener('click', onClickOutside)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('resize', onResize)
    const observer = new ResizeObserver(updateOverflow)
    observer.observe(el)
    requestAnimationFrame(() => {
      centerSelected('auto')
      updateOverflow()
    })

    return () => {
      el.removeEventListener('wheel', onWheel)
      document.removeEventListener('click', onClickOutside)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('resize', onResize)
      observer.disconnect()
    }
  }, [centerSelected, closeMenu, positionMenu, updateOverflow])

  return (
    <div className="mb-4 select-none relative">
      <div
        ref={scrollRef}
        data-genre-scroll
        role="presentation"
        className="flex gap-2 overflow-x-auto pt-8 -ml-1 pl-1 pr-12 pb-2 [scroll-padding-inline:2.5rem] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [-webkit-overflow-scrolling:touch]"
        onScroll={() => {
          if (menuOpenRef.current) positionMenu()
          updateOverflow()
        }}
        {...dragEvents}
      >
        <button
          ref={menuButtonRef}
          type="button"
          className={`chip shrink-0 cursor-pointer flex items-center justify-center ${
            menuOpen
              ? 'gloss-light bg-white text-black'
              : 'gloss bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100'
          }`}
          title="Menu"
          aria-label="Menu"
          onClick={toggleMenu}
        >
          <Menu className="w-3.5 h-3.5" strokeWidth={2.5} />
        </button>

        {knownHistory ? (
          <Link
            href="/history"
            prefetch={false}
            title="History"
            aria-label="History"
            draggable="false"
            className="gloss px-3 py-1.5 rounded-full bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 transition-colors shrink-0 flex items-center [-webkit-user-drag:none] animate-[fadeSlideIn_250ms_ease-out]"
          >
            <History className="w-3.5 h-3.5" />
          </Link>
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
          ref={menuRef}
          className="fixed w-40 bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl p-2 z-50 origin-top-left animate-[fadeSlideIn_120ms_ease-out]"
          style={menuStyle}
          role="presentation"
          onClick={closeMenu}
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
          <Link href="/docs" target="_blank" rel="noopener" prefetch={false} className="menu-item">
            <BookOpen className="w-4 h-4" />
            API Docs
            <ExternalLink className="w-3 h-3 ml-auto opacity-50" />
          </Link>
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
