'use client'

import { ChevronLeft } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { AnimeCharacter, OtakudesuInfo } from '@/shared/types/player'
import type { AnimeRelation } from '@/shared/types'
import { useDraggable } from 'react-use-draggable-scroll'
import { canGoBack } from '@/shared/navigation'
import { useScrollMemory } from '@/hooks/use-scroll-memory'
import { CharacterList } from '@/components/anime/CharacterList'
import { EpisodeList } from '@/components/anime/EpisodeList'
import { RelatedAnime } from '@/components/anime/RelatedAnime'
import { SynopsisSection } from '@/components/anime/SynopsisSection'

interface AnimeDetailViewProps {
  malId: number
  title: string
  japaneseTitle?: string
  thumbnail: string
  genres: { name: string; slug: string }[]
  otakudesu: OtakudesuInfo
  episodes: number[]
  synopsis: string
  characters: AnimeCharacter[]
  relations: AnimeRelation[]
  hideBack?: boolean
}

export function AnimeDetailView({
  malId,
  title,
  thumbnail,
  genres,
  otakudesu,
  episodes,
  synopsis,
  characters,
  relations = [],
  hideBack = false,
}: AnimeDetailViewProps) {
  const router = useRouter()
  const episodesScrollRef = useRef<HTMLDivElement | null>(null)
  const setEpisodesScrollMemory = useScrollMemory<HTMLDivElement>(`episodes:${malId}`)
  const [hasMoreTop, setHasMoreTop] = useState(false)
  const [hasMoreBottom, setHasMoreBottom] = useState(false)
  const { events: episodeDragEvents } = useDraggable(episodesScrollRef as React.MutableRefObject<HTMLElement>, {
    safeDisplacement: 4,
  })

  const setEpisodesScroll = useCallback(
    (element: HTMLDivElement | null) => {
      episodesScrollRef.current = element
      setEpisodesScrollMemory(element)
    },
    [setEpisodesScrollMemory],
  )

  const infoItems = [
    { label: 'Status', value: otakudesu.status },
    { label: 'Studio', value: otakudesu.studio },
  ].filter(item => item.value)

  const updateEpisodesOverflow = useCallback(() => {
    const el = episodesScrollRef.current
    if (!el) return
    setHasMoreTop(el.scrollTop > 1)
    setHasMoreBottom(el.scrollTop + el.clientHeight < el.scrollHeight - 1)
  }, [])

  function goBack() {
    if (canGoBack()) router.back()
    else router.replace('/history')
  }

  useEffect(() => {
    if (episodes.length === 0) return
    const frame = requestAnimationFrame(updateEpisodesOverflow)
    return () => cancelAnimationFrame(frame)
  }, [episodes.length, updateEpisodesOverflow])

  useEffect(() => {
    const el = episodesScrollRef.current
    if (!el) return
    const observer = new ResizeObserver(updateEpisodesOverflow)
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    updateEpisodesOverflow()
    return () => observer.disconnect()
  }, [updateEpisodesOverflow])

  const backdropHeight = hideBack ? 'h-[80vh]' : 'h-[140vh]'

  return (
    <div className="relative overflow-hidden min-h-full">
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-0 overflow-hidden ${backdropHeight} [mask-image:linear-gradient(to_bottom,black_60%,transparent)]`}
      >
        <Image
          src={thumbnail}
          alt=""
          aria-hidden="true"
          fill
          sizes="20vw"
          className="object-cover blur-xl opacity-15 pointer-events-none transform-gpu [contain:strict]"
        />
      </div>
      <div className="absolute inset-0 z-[1] bg-[linear-gradient(to_bottom,rgba(0,0,0,0.2)_0%,rgba(0,0,0,0.35)_15%,rgba(0,0,0,0.55)_30%,rgba(0,0,0,0.75)_45%,rgba(0,0,0,0.9)_60%,rgba(0,0,0,1)_75%)] lg:bg-[linear-gradient(to_bottom,rgba(0,0,0,0.15)_0%,rgba(0,0,0,0.3)_15%,rgba(0,0,0,0.45)_30%,rgba(0,0,0,0.6)_45%,rgba(0,0,0,0.8)_60%,rgba(0,0,0,0.95)_75%,rgba(0,0,0,1)_85%)]" />

      <div className="relative z-10">
        <section className={`max-w-6xl mx-auto ${hideBack ? 'px-4 sm:px-6 py-6' : 'px-6 py-8'}`}>
          {!hideBack ? (
            <div className="mb-4">
              <button
                type="button"
                className="gloss inline-flex items-center gap-1 text-sm px-3 py-1 rounded-full bg-white/15 text-zinc-200 hover:bg-white/25 transition-colors w-fit cursor-pointer"
                onClick={goBack}
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
            </div>
          ) : null}
          <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(280px,360px)] md:gap-8 xl:gap-10">
            <div className="flex min-w-0 items-start gap-4 md:col-start-1 md:row-start-1">
              <Image
                src={thumbnail}
                alt={title}
                width={300}
                height={400}
                priority
                className="flex-shrink-0 w-32 sm:w-40 lg:w-48 xl:w-56 aspect-[3/4] object-cover rounded-lg shadow-2xl shadow-black/50 [filter:brightness(0.9)]"
              />
              <div className="flex-1 min-w-0">
                <h1
                  className="detail-title font-semibold tracking-[-0.015em] text-zinc-100 leading-tight"
                  style={{ '--title-length': String(Math.max(title.length, 1)) } as React.CSSProperties}
                >
                  {title}
                </h1>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {genres.map(genre => (
                    <Link
                      key={genre.slug}
                      href={`/${genre.slug}`}
                      prefetch={false}
                      className="gloss text-xs px-2 py-0.5 rounded-full bg-white/15 text-zinc-200 hover:bg-white/25 transition-colors"
                    >
                      {genre.name}
                    </Link>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 mt-2 text-xs text-zinc-400 md:hidden">
                  {[otakudesu.studio].filter(Boolean).map((text, index) => (
                    <span key={text} className="flex items-center gap-1.5">
                      {index > 0 ? <span className="w-1 h-1 rounded-full bg-zinc-500 shrink-0" /> : null}
                      <span>{text}</span>
                    </span>
                  ))}
                </div>
                <div className="hidden md:block md:mt-5">
                  <section>
                    <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
                      {infoItems.map(item => (
                        <div key={item.label} className="flex justify-between gap-2 sm:block">
                          <span className="text-zinc-400 text-[11px] font-medium uppercase tracking-[0.1em] [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
                            {item.label}
                          </span>
                          <span className="sm:ml-0 sm:block text-zinc-100 text-sm [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
                            {item.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </div>

            <div className="md:hidden">
              <h2 className="section-heading mb-2">Episodes</h2>
              <EpisodeList episodes={episodes} malId={malId} />
            </div>

            <div className="hidden md:relative md:block md:col-start-2 md:row-start-1">
              <div className="flex flex-col md:absolute md:inset-x-0 md:top-0 md:max-h-full">
                <h2 className="section-heading mb-3 shrink-0">Episodes</h2>
                <div className="relative flex min-h-0 flex-1 flex-col">
                  <div
                    ref={setEpisodesScroll}
                    className="min-h-0 flex-1 select-none overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [-webkit-overflow-scrolling:touch]"
                    onScroll={updateEpisodesOverflow}
                    {...episodeDragEvents}
                  >
                    <EpisodeList episodes={episodes} malId={malId} />
                  </div>
                  {hasMoreTop ? (
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-background to-transparent" aria-hidden="true" />
                  ) : null}
                  {hasMoreBottom ? (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-background to-transparent" aria-hidden="true" />
                  ) : null}
                </div>
              </div>
            </div>

            <div className="min-w-0 md:row-start-2 md:col-span-2">
              <SynopsisSection synopsis={synopsis} />
            </div>

            {characters && characters.length > 0 ? (
              <div className="min-w-0 md:row-start-3 md:col-span-2">
                <CharacterList characters={characters} />
              </div>
            ) : null}

            {relations.length > 0 ? (
              <div className="min-w-0 md:row-start-4 md:col-span-2">
                <RelatedAnime relations={relations} />
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  )
}
