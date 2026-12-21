import * as cheerio from 'cheerio/slim'
import { Effect } from 'effect'
import { encodeSourceRef } from '@/modules/sources/ref'
import { Http, type PlainOptions } from '@/server/net/http'
import { createTitleCleaner, resolveHttpMirror, safeDecodeURIComponent, type TitleCleanupRule } from '@/modules/sources/shared'
import type { AnimeSource, ScrapedEpisode, ScrapedListPage, ScrapedAnimeCard, ScrapedAnimeDetail, SourceEffect } from '@/modules/sources/types'

const BASE_URL = 'https://astronime.com'
const TIMEOUT_MS = 12000

const PROXIED: PlainOptions = { proxy: true }

const TITLE_CLEANUP: TitleCleanupRule[] = [/\s*Sub(title)?\s*Indo(nesia)?/gi]

const cleanTitle = createTitleCleaner(TITLE_CLEANUP)

function seriesSlugFromHref(href: string): string {
  return safeDecodeURIComponent(href.match(/\/anime\/([^/]+)\/?$/)?.[1] ?? '')
}

function asciiSlug(slug: string): string {
  const normalized = slug
    .replace(/[^\x20-\x7e]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || slug
}

function episodeSlugFromHref(href: string): string {
  try {
    const parsed = new URL(href)
    if (parsed.hostname !== new URL(BASE_URL).hostname) return ''
    return safeDecodeURIComponent(parsed.pathname.replace(/^\/|\/$/g, '').split('/')[0] ?? '')
  } catch {
    return ''
  }
}

function parseCards($: cheerio.CheerioAPI): ScrapedAnimeCard[] {
  const cards: ScrapedAnimeCard[] = []
  $('article.animpost').each((_, el) => {
    const $el = $(el)
    const href = $el.find('.animposx > a[href*="/anime/"]').first().attr('href') || ''
    const slug = seriesSlugFromHref(href)
    if (!slug) return
    const statusText = $el.find('.data .type').first().text().trim().toLowerCase()
    const status = statusText.includes('ongoing')
      ? ('ONGOING' as const)
      : statusText.includes('completed')
        ? ('COMPLETED' as const)
        : undefined
    cards.push({
      slug,
      date: '',
      ...(status ? { status } : {}),
    })
  })
  return cards
}

function scrapeListFresh(status: 'ongoing' | 'completed', page: number): SourceEffect<ScrapedListPage> {
  return Effect.gen(function* () {
    const statusParam = status === 'ongoing' ? 'Currently Airing' : 'Finished Airing'
    const query = `title=&order=&status=${encodeURIComponent(statusParam)}&type=`
    const url = page > 1 ? `${BASE_URL}/daftar-anime/page/${page}/?${query}` : `${BASE_URL}/daftar-anime/?${query}`
    const http = yield* Http
    const html = yield* http.html(url, TIMEOUT_MS, PROXIED)
    const $ = cheerio.load(html)
    let totalPages = page
    $('a[href]').each((_, el) => {
      const match = ($(el).attr('href') || '').match(/\/daftar-anime\/page\/(\d+)/)
      if (match) totalPages = Math.max(totalPages, Number(match[1]))
    })
    return { anime: parseCards($), totalPages }
  })
}

function scrapeAnimeDetailFresh(slug: string): SourceEffect<ScrapedAnimeDetail | null> {
  return Effect.gen(function* () {
    const http = yield* Http
    const fallback = asciiSlug(slug)
    const html = yield* http.html(`${BASE_URL}/anime/${slug}/`, TIMEOUT_MS, PROXIED).pipe(
      Effect.catchIf(
        error => error.status === 404 && fallback !== slug,
        () => http.html(`${BASE_URL}/anime/${fallback}/`, TIMEOUT_MS, PROXIED),
      ),
    )
    const $ = cheerio.load(html)
    const title = cleanTitle($('h1.entry-title').first().text())
    if (!title) return null

    const info = $('.alternati > span')
      .not('.type')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean)
    const episodes = $('.epsleft')
      .map((_, el) => {
        const $el = $(el)
        const href = $el.find('.lchx a').attr('href') || ''
        const episodeSlug = episodeSlugFromHref(href)
        const episodeTitle = cleanTitle($el.find('.lchx a').text())
        if (!episodeSlug || !episodeTitle) return null
        return { title: episodeTitle, slug: episodeSlug, date: $el.find('.date').text().trim() }
      })
      .get()
      .filter((episode): episode is { title: string; slug: string; date: string } => episode !== null)

    return {
      title,
      japanese: '',
      status: info[0] ?? '',
      releaseDate: info[2] ?? '',
      episodes,
    }
  })
}

interface ServerOption {
  post: string
  nume: string
  type: string
  name: string
}

function resolvePlayer(option: ServerOption): SourceEffect<string | null> {
  return Effect.gen(function* () {
    const body = `action=player_ajax&post=${encodeURIComponent(option.post)}&nume=${encodeURIComponent(option.nume)}&type=${encodeURIComponent(option.type)}`
    const http = yield* Http
    const html = yield* http.formText(`${BASE_URL}/wp-admin/admin-ajax.php`, body, BASE_URL, PROXIED)
    return html.match(/src=['"]([^'"]+)['"]/)?.[1] ?? null
  }).pipe(Effect.catch(() => Effect.succeed(null)))
}

function scrapeEpisodeFresh(slug: string): SourceEffect<ScrapedEpisode | null> {
  return Effect.gen(function* () {
    const http = yield* Http
    const html = yield* http.html(`${BASE_URL}/${slug}/`, TIMEOUT_MS, PROXIED)
    const $ = cheerio.load(html)
    const title = cleanTitle($('h1.entry-title').first().text())
    if (!title) return null

    let animeSlug = ''
    let animeTitle = ''
    $('a[href*="/anime/"]').each((_, el) => {
      if (animeSlug) return
      const href = $(el).attr('href') || ''
      const candidate = seriesSlugFromHref(href)
      const text = $(el).text().trim()
      if (!candidate || !text || /^(anime|semua episode|view all)$/i.test(text)) return
      animeSlug = candidate
      animeTitle = text
    })

    const options: ServerOption[] = $('.east_player_option')
      .map((_, el) => {
        const $el = $(el)
        return {
          post: $el.attr('data-post') || '',
          nume: $el.attr('data-nume') || '',
          type: $el.attr('data-type') || 'urliframe',
          name: $el.find('span').first().text().trim() || 'Server',
        }
      })
      .get()
      .filter(option => option.post && option.nume)

    const resolved = yield* Effect.forEach(
      options,
      option => resolvePlayer(option).pipe(Effect.map(embedUrl => ({ option, embedUrl }))),
      { concurrency: 'unbounded' },
    )
    const sources: { name: string; dataContent: string }[] = []
    for (const { option, embedUrl } of resolved) {
      if (!embedUrl) continue
      sources.push({ name: option.name, dataContent: yield* Effect.promise(() => encodeSourceRef(`astronime:${embedUrl}`)) })
    }

    return {
      title,
      animeSlug,
      animeTitle,
      mirrors: sources.length > 0 ? [{ quality: 'default', sources }] : [],
      episodeNav: [],
      thumbnail: $('.info_episode img').first().attr('src') || '',
    }
  })
}

export const astronime: AnimeSource = {
  id: 'astronime',
  name: 'Astronime',
  baseUrl: BASE_URL,
  ongoingFresh: page => scrapeListFresh('ongoing', page),
  completedFresh: page => scrapeListFresh('completed', page),
  detailFresh: scrapeAnimeDetailFresh,
  episodeFresh: scrapeEpisodeFresh,
  resolveMirror: resolveHttpMirror,
}
