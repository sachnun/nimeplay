import { Effect } from 'effect'
import { animein } from '@/modules/sources/animein'
import { astronime } from '@/modules/sources/astronime'
import { nakanime } from '@/modules/sources/nakanime'
import { otakudesu } from '@/modules/sources/otakudesu'
import { sokuja } from '@/modules/sources/sokuja'
import type { AnimeSource, ScrapedEpisode, SourceEffect } from '@/modules/sources/types'
import { ylnime } from '@/modules/sources/ylnime'

const SOURCES: Record<string, AnimeSource> = {
  animein,
  astronime,
  nakanime,
  otakudesu,
  sokuja,
  ylnime,
}

const SOURCE_ORDER = ['otakudesu', 'ylnime', 'sokuja', 'animein', 'nakanime', 'astronime']

class SourceRegistry {
  private readonly sources: Record<string, AnimeSource>
  private readonly order: readonly string[]

  constructor(sources: Record<string, AnimeSource> = SOURCES, order: readonly string[] = SOURCE_ORDER) {
    this.sources = sources
    this.order = order
  }

  rank(id: string): number {
    const index = this.order.indexOf(id)
    return index === -1 ? this.order.length : index
  }

  list(): AnimeSource[] {
    return Object.values(this.sources)
  }

  split(slug: string): { source: AnimeSource; rest: string } | null {
    const index = slug.indexOf(':')
    if (index <= 0) return null
    const source = this.sources[slug.slice(0, index)]
    const rest = slug.slice(index + 1)
    if (!source || !rest) return null
    return { source, rest }
  }

  scrapeEpisode(slug: string): SourceEffect<ScrapedEpisode | null> {
    const split = this.split(slug)
    if (!split) return Effect.succeed(null)
    return split.source.episodeFresh(split.rest)
  }

  resolveMirror(dataContent: string): SourceEffect<string | null> {
    const split = this.split(dataContent)
    if (!split) return Effect.succeed(null)
    return split.source.resolveMirror(split.rest)
  }
}

const sourceRegistry = new SourceRegistry()

export function sourceRank(id: string): number {
  return sourceRegistry.rank(id)
}

export function getSources(): AnimeSource[] {
  return sourceRegistry.list()
}

export function splitSource(slug: string): { source: AnimeSource; rest: string } | null {
  return sourceRegistry.split(slug)
}

export function scrapeEpisode(slug: string): SourceEffect<ScrapedEpisode | null> {
  return sourceRegistry.scrapeEpisode(slug)
}

export function resolveMirror(dataContent: string): SourceEffect<string | null> {
  return sourceRegistry.resolveMirror(dataContent)
}
