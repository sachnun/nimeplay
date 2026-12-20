'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AnimeCharacter } from '@/shared/types'

const DESKTOP_MEDIA = '(min-width: 768px)'
const MOBILE_ROWS = 5
const DESKTOP_ROWS = 3
const EMPTY_CHARACTERS: AnimeCharacter[] = []

export function CharacterList({ characters }: { characters?: AnimeCharacter[] }) {
  const list = characters ?? EMPTY_CHARACTERS
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const gridRef = useRef<HTMLDivElement | null>(null)
  const [rows, setRows] = useState(MOBILE_ROWS)
  const [columns, setColumns] = useState(2)
  const [activePage, setActivePage] = useState(0)

  const pageSize = columns * rows
  const pages = useMemo(() => {
    const result: AnimeCharacter[][] = []
    for (let index = 0; index < list.length; index += pageSize) {
      result.push(list.slice(index, index + pageSize))
    }
    return result
  }, [list, pageSize])
  const pageCount = pages.length

  const measureColumns = useCallback(() => {
    const grid = gridRef.current
    if (!grid) return
    const template = getComputedStyle(grid).gridTemplateColumns
    const count = template.split(' ').filter(Boolean).length
    if (count > 0) setColumns(count)
  }, [])

  useEffect(() => {
    const media = window.matchMedia(DESKTOP_MEDIA)
    const update = () => setRows(media.matches ? DESKTOP_ROWS : MOBILE_ROWS)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    measureColumns()
    const observer = new ResizeObserver(measureColumns)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [measureColumns])

  const currentPage = pageCount > 0 ? Math.min(activePage, pageCount - 1) : 0

  function goToPage(index: number) {
    const viewport = viewportRef.current
    if (!viewport) return
    const target = Math.max(0, Math.min(index, pageCount - 1))
    setActivePage(target)
    viewport.scrollTo({ left: target * viewport.clientWidth, behavior: 'smooth' })
  }

  function handleScroll() {
    const viewport = viewportRef.current
    if (!viewport || viewport.clientWidth === 0) return
    const index = Math.round(viewport.scrollLeft / viewport.clientWidth)
    setActivePage(Math.max(0, Math.min(index, pageCount - 1)))
  }

  if (list.length === 0) return null

  return (
    <section className="@container">
      <h2 className="section-heading mb-3">Characters</h2>
      <div
        ref={viewportRef}
        onScroll={handleScroll}
        className="flex overflow-x-auto overscroll-x-contain snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [-webkit-overflow-scrolling:touch]"
      >
        {pages.map((page, pageIndex) => (
          <div key={pageIndex} className="w-full flex-shrink-0 snap-start overflow-hidden [content-visibility:auto] [contain-intrinsic-size:auto_260px]">
            <div
              ref={pageIndex === 0 ? gridRef : undefined}
              className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:gap-x-4 @[420px]:[grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]"
            >
              {page.map(char => (
                <div key={char.name} className="flex items-center gap-2 sm:gap-2.5 min-w-0 rounded-lg px-1.5 py-1 -mx-1.5">
                  {char.imageUrl ? (
                    <img
                      src={char.imageUrl}
                      alt={char.name}
                      width={40}
                      height={40}
                      loading="lazy"
                      decoding="async"
                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-zinc-800 flex-shrink-0" />
                  )}
                  <div className="min-w-0">
                    <span
                      className={`select-text text-[13px] leading-snug text-zinc-200 truncate block tracking-[-0.006em] ${char.role === 'Main' ? 'font-semibold' : 'font-medium'}`}
                    >
                      {char.name}
                    </span>
                    {char.voiceActor ? (
                      <span className="text-[11px] leading-snug text-zinc-500 truncate block">
                        CV: <span className="select-text">{char.voiceActor.name}</span>
                      </span>
                    ) : (
                      <span className={`text-[11px] leading-snug ${char.role === 'Main' ? 'text-white' : 'text-zinc-500'}`}>
                        {char.role}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {pageCount > 1 ? (
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {pages.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Character page ${index + 1}`}
              aria-current={index === currentPage ? 'true' : undefined}
              onClick={() => goToPage(index)}
              className={`relative h-1.5 w-1.5 rounded-full transition-colors cursor-pointer after:absolute after:-inset-1.5 after:content-[''] ${
                index === currentPage ? 'bg-white' : 'bg-white/25 hover:bg-white/50'
              }`}
            />
          ))}
        </div>
      ) : null}
    </section>
  )
}
