'use client'

import { useQuery } from '@tanstack/react-query'
import { Loader2, Search, X } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useDebounceValue, useMediaQuery } from 'usehooks-ts'
import { searchAnime } from '#lib/api'
import { FocusScope, plainClick, useFocusTarget, useMountFocus } from '#lib/focus-target'
import { scrollOnNavigate } from '#lib/navigation'

interface SearchBarProps {
  open: boolean
  onclose: () => void
  onopen: () => void
  genreSlug?: string
}

export function SearchBar({ open, onclose, onopen, genreSlug }: SearchBarProps) {
  const [query, setQuery] = useState('')
  const [debouncedQuery] = useDebounceValue(query, 500)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const pendingQueryRef = useRef('')
  const isDesktop = useMediaQuery('(hover: hover) and (pointer: fine)', { defaultValue: true })
  const trimmed = debouncedQuery.trim()
  const moveCaret = useCallback((direction: string) => {
    const input = inputRef.current
    if (!input || document.activeElement !== input) return false
    if (direction !== 'left' && direction !== 'right') return false
    const start = input.selectionStart ?? 0
    const end = input.selectionEnd ?? start
    const next =
      direction === 'left'
        ? start === end
          ? Math.max(0, start - 1)
          : start
        : start === end
          ? Math.min(input.value.length, end + 1)
          : end
    input.setSelectionRange(next, next)
    return true
  }, [])

  const { ref: panelRef } = useFocusTarget({ focusKey: 'search-scope', isFocusBoundary: true, saveLastFocusedChild: true })

  const inputFocus = useFocusTarget({
    focusKey: 'search-input',
    saveLastFocusedChild: true,
    onArrowPress: direction => !moveCaret(direction),
  })

  const { data: results = [], isFetching } = useQuery({
    queryKey: ['search', trimmed, genreSlug],
    queryFn: () => searchAnime(trimmed, genreSlug),
    enabled: open && trimmed.length > 0,
    staleTime: 300_000,
  })

  useEffect(() => {
    if (!open) {
      document.body.style.overflow = ''
      return
    }
    if (pendingQueryRef.current) {
      setQuery(pendingQueryRef.current)
      pendingQueryRef.current = ''
    }
    document.body.style.overflow = 'hidden'
  }, [open])

  useMountFocus(inputFocus.focusSelf, open, 50)

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && open) {
        onclose()
        return
      }
      if (open || event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target instanceof HTMLElement ? event.target : null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      if (!isDesktop) return
      pendingQueryRef.current += event.key
      onopen()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onclose, onopen, isDesktop])

  useEffect(() => {
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm pt-[calc(env(safe-area-inset-top)+0.75rem)] px-3 sm:px-4 sm:pt-[20vh] cursor-pointer"
      role="button"
      tabIndex={-1}
      data-spatial-scope
      onClick={event => {
        if (event.target === event.currentTarget) onclose()
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') onclose()
      }}
    >
      <div
        ref={panelRef}
        data-focus-key="search-scope"
        className="w-full max-w-lg bg-zinc-900 rounded-xl border border-zinc-800 shadow-2xl flex flex-col max-h-[70dvh] sm:max-h-[70vh] cursor-default"
      >
        <FocusScope focusKey="search-scope">
          <div className="flex items-center gap-3 px-4 py-3">
            <Search className="w-5 h-5 text-zinc-400 shrink-0" />
            <input
              ref={node => {
                inputRef.current = node
                inputFocus.ref(node)
              }}
              data-focus-key="search-input"
              value={query}
              onChange={event => setQuery(event.target.value)}
              type="text"
              placeholder="Search anime..."
              className="flex-1 bg-transparent text-lg text-zinc-100 placeholder-zinc-500 outline-none"
            />
            <button
              type="button"
              disabled={isFetching}
              className="text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer disabled:cursor-default"
              onClick={() => (query ? setQuery('') : onclose())}
            >
              {isFetching ? <Loader2 className="w-5 h-5 animate-spin" /> : <X className="w-5 h-5" />}
            </button>
          </div>

          {results.length > 0 ? (
            <div className="overflow-y-auto border-t border-zinc-800 p-4">
              <div className="flex flex-col divide-y divide-zinc-800">
                {results.map(result => (
                  <SearchResult
                    key={result.malId}
                    malId={result.malId}
                    title={result.title}
                    status={result.status}
                    genres={result.genres}
                    thumbnail={result.thumbnail}
                    onclose={onclose}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </FocusScope>
      </div>
    </div>
  )
}

interface SearchResultProps {
  malId: number
  title: string
  status: string
  genres?: string
  thumbnail: string
  onclose: () => void
}

function SearchResult({ malId, title, status, genres, thumbnail, onclose }: SearchResultProps) {
  const router = useRouter()
  const href = `/anime/${malId}`
  const open = () => {
    onclose()
    router.push(href, { scroll: scrollOnNavigate(href) })
  }
  const { ref, focused } = useFocusTarget({ focusKey: `search-result-${malId}`, onEnterPress: open })

  return (
    <Link
      ref={ref}
      href={href}
      prefetch={false}
      data-focus-key={`search-result-${malId}`}
      onClick={event => {
        if (!plainClick(event)) return
        event.preventDefault()
        open()
      }}
      className={`flex items-center gap-3 px-2 py-2.5 hover:bg-zinc-800/50 rounded-lg transition-colors ${focused ? 'bg-zinc-800/70' : ''}`}
    >
      <Image
        src={thumbnail}
        alt={title}
        width={48}
        height={64}
        sizes="48px"
        className="w-12 h-16 rounded object-cover shrink-0 [filter:brightness(0.9)]"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-zinc-100 leading-snug line-clamp-1">{title}</p>
        <p className="text-xs text-zinc-400 mt-0.5">{status}</p>
        {genres ? <p className="text-xs text-zinc-500 mt-0.5 line-clamp-1">{genres}</p> : null}
      </div>
    </Link>
  )
}
