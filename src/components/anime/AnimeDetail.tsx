'use client'

import { ChevronLeft, ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCanNavigateBack } from '@/hooks/use-can-navigate-back'
import { useCursedAnime } from '@/shared/easter-egg'
import { canNavigateBack } from '@/shared/navigation'
import type { AnimeCharacter, OtakudesuInfo } from '@/shared/types/player'
import type { AnimeRelation } from '@/shared/types'
import { AnimeDetailSkeleton } from '@/components/anime/AnimeDetailSkeleton'
import { CharacterList } from '@/components/anime/CharacterList'
import { EpisodeList } from '@/components/anime/EpisodeList'
import { RelatedAnime } from '@/components/anime/RelatedAnime'
import { SynopsisSection } from '@/components/anime/SynopsisSection'

const EPISODE_SIDEBAR_LIMIT = 24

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
}: AnimeDetailViewProps) {
  const router = useRouter()
  const canBack = useCanNavigateBack()
  const cursed = useCursedAnime(malId)
  const hasManyEpisodes = episodes.length > EPISODE_SIDEBAR_LIMIT

  if (cursed) return <AnimeDetailSkeleton cursed />

  const infoItems = [{ label: 'Studio', value: otakudesu.studio }].filter(item => item.value)

  function goBack() {
    if (canNavigateBack(window)) router.back()
    else router.push('/')
  }

  return (
    <div className="relative overflow-hidden min-h-full">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-0 overflow-hidden h-[140vh] [mask-image:linear-gradient(to_bottom,black_60%,transparent)]"
      >
        <img
          src={thumbnail}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover blur-xl opacity-15 pointer-events-none transform-gpu [contain:strict]"
        />
      </div>
      <div className="absolute inset-x-0 top-0 z-[1] h-[140vh] bg-[linear-gradient(to_bottom,rgba(0,0,0,0.2)_0%,rgba(0,0,0,0.35)_15%,rgba(0,0,0,0.55)_30%,rgba(0,0,0,0.75)_45%,rgba(0,0,0,0.9)_60%,rgba(0,0,0,1)_75%,rgba(0,0,0,1)_85%,rgba(0,0,0,0)_100%)] lg:bg-[linear-gradient(to_bottom,rgba(0,0,0,0.15)_0%,rgba(0,0,0,0.3)_15%,rgba(0,0,0,0.45)_30%,rgba(0,0,0,0.6)_45%,rgba(0,0,0,0.8)_60%,rgba(0,0,0,0.95)_75%,rgba(0,0,0,1)_85%,rgba(0,0,0,1)_90%,rgba(0,0,0,0)_100%)]" />

      <div className="relative z-10">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <div className="mb-4">
            {canBack ? (
              <button
                type="button"
                className="gloss inline-flex items-center gap-1 text-sm px-3 py-1 rounded-full bg-white/15 text-zinc-200 hover:bg-white/25 transition-colors w-fit cursor-pointer"
                onClick={goBack}
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <Link
                href="/"
                prefetch={false}
                className="gloss inline-flex items-center gap-1 text-sm px-3 py-1 rounded-full bg-white/15 text-zinc-200 hover:bg-white/25 transition-colors w-fit cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Catalog
              </Link>
            )}
          </div>
          <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(280px,360px)] md:gap-8 xl:gap-10">
            <div
              className={`flex min-w-0 items-start gap-4 md:col-start-1 md:row-start-1${hasManyEpisodes ? ' md:col-span-2' : ''}`}
            >
              <div className="group relative flex-shrink-0 w-32 sm:w-40 lg:w-48 xl:w-56 rounded-lg">
                <img
                  src={thumbnail}
                  alt={title}
                  width={300}
                  height={400}
                  loading="eager"
                  fetchPriority="high"
                  className="w-full aspect-[3/4] object-cover rounded-lg shadow-2xl shadow-black/50 [filter:brightness(0.9)]"
                />
                <div aria-hidden="true" className="poster-shine" />
                <a
                  href={`https://myanimelist.net/anime/${malId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="MyAnimeList"
                  title="Lihat di MyAnimeList"
                  className="gloss absolute bottom-2 left-2 inline-flex items-center justify-center w-7 h-7 rounded-full bg-black/60 text-zinc-100 hover:bg-black/80 backdrop-blur-sm transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
              <div className="flex-1 min-w-0">
                <h1
                  className="detail-title select-text font-semibold tracking-[-0.015em] text-zinc-100 leading-tight"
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
                      <span className="select-text">{text}</span>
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
                          <span className="select-text sm:ml-0 sm:block text-zinc-100 text-sm [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
                            {item.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </div>

            {hasManyEpisodes ? (
              <div className="md:col-span-2 md:row-start-2">
                <h2 className="section-heading mb-2 md:mb-3">Episodes</h2>
                <EpisodeList episodes={episodes} malId={malId} />
              </div>
            ) : (
              <>
                <div className="md:hidden">
                  <h2 className="section-heading mb-2">Episodes</h2>
                  <EpisodeList episodes={episodes} malId={malId} />
                </div>

                <div className="hidden md:block md:col-start-2 md:row-start-1">
                  <h2 className="section-heading mb-3">Episodes</h2>
                  <EpisodeList episodes={episodes} malId={malId} />
                </div>
              </>
            )}

            <div
              className={`min-w-0 md:col-span-2 ${hasManyEpisodes ? 'md:row-start-3' : 'md:row-start-2'}`}
            >
              <SynopsisSection synopsis={synopsis} />
            </div>

            {characters && characters.length > 0 ? (
              <div
                className={`min-w-0 md:col-span-2 ${hasManyEpisodes ? 'md:row-start-4' : 'md:row-start-3'}`}
              >
                <CharacterList characters={characters} />
              </div>
            ) : null}

            {relations.length > 0 ? (
              <div
                className={`min-w-0 md:col-span-2 ${hasManyEpisodes ? 'md:row-start-5' : 'md:row-start-4'}`}
              >
                <RelatedAnime relations={relations} />
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  )
}
