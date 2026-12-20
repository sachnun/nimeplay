'use client'

import { useQuery } from '@tanstack/react-query'
import { Loader2, Search, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useDebounceValue, useMediaQuery } from 'usehooks-ts'
import { searchAnime } from '@/actions/catalog'
import { activateEasterEgg, isEasterEggCommand, pickSearchPlaceholder } from '@/shared/easter-egg'
import { hasModifierKey, isSelectKey } from '@/shared/keyboard'
import { animePath } from '@/shared/navigation'

interface SearchBarProps {
  open: boolean
  onclose: () => void
  onopen: () => void
  genreSlug?: string
}

export function SearchBar({ open, onclose, onopen, genreSlug }: SearchBarProps) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [placeholder] = useState(() => pickSearchPlaceholder())
  const [debouncedQuery] = useDebounceValue(query, 500)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const pendingQueryRef = useRef('')
  const isDesktop = useMediaQuery('(hover: hover) and (pointer: fine)', { defaultValue: true })
  const trimmed = debouncedQuery.trim()

  const { data: results = [], isFetching } = useQuery({
    queryKey: ['search', trimmed, genreSlug],
    queryFn: () => searchAnime(trimmed, genreSlug),
    enabled: open && trimmed.length > 0 && !isEasterEggCommand(trimmed),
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
    const timer = setTimeout(() => inputRef.current?.focus(), 50)
    return () => clearTimeout(timer)
  }, [open])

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
      data-spatial-input-down
      onClick={event => {
        if (event.target === event.currentTarget) onclose()
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') onclose()
      }}
    >
      <div className="w-full max-w-lg bg-zinc-900 rounded-xl border border-zinc-800 shadow-2xl flex flex-col max-h-[70dvh] sm:max-h-[70vh] cursor-default">
        <div className="flex items-center gap-3 px-4 py-3">
          <Search className="w-5 h-5 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              const native = event.nativeEvent
              if (native.isComposing || native.repeat || hasModifierKey(native) || !isSelectKey(native)) return
              if (isEasterEggCommand(query)) {
                event.preventDefault()
                activateEasterEgg(genreSlug)
                setQuery('')
                onclose()
                return
              }
              const first = results[0]
              if (!first) return
              event.preventDefault()
              onclose()
              router.push(animePath(first.malId))
            }}
            type="text"
            placeholder={placeholder}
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
                <Link
                  key={result.malId}
                  href={animePath(result.malId)}
                  prefetch={false}
                  className="flex items-center gap-3 px-2 py-2.5 hover:bg-zinc-800/50 rounded-lg transition-colors [content-visibility:auto] [contain-intrinsic-size:auto_84px]"
                  onClick={onclose}
                >
                  <img
                    src={result.thumbnail}
                    alt={result.title}
                    width={48}
                    height={64}
                    loading="lazy"
                    className="w-12 h-16 rounded object-cover shrink-0 [filter:brightness(0.9)]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-zinc-100 leading-snug line-clamp-1">{result.title}</p>
                    <p className="text-xs text-zinc-400 mt-0.5">{result.status}</p>
                    {result.genres ? <p className="text-xs text-zinc-500 mt-0.5 line-clamp-1">{result.genres}</p> : null}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
