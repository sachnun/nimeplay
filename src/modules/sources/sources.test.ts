import { describe, expect, test } from 'vitest'
import * as cheerio from 'cheerio/slim'
import { Effect, Layer } from 'effect'
import { Http } from '@/server/net/http'
import { NetError } from '@/server/net/rate'
import { decodeSourceRef } from '@/modules/sources/ref'
import { astronime } from '@/modules/sources/astronime'
import { parseStreams, ylnime } from '@/modules/sources/ylnime'
import { otakudesu } from '@/modules/sources/otakudesu'
import { animein } from '@/modules/sources/animein'
import { nakanime } from '@/modules/sources/nakanime'
import { primeBaseUrl, sokuja } from '@/modules/sources/sokuja'

const YLNIME_DETAIL_HTML = `<html><body>
<div class="col-md-9"><h1>Naruto</h1><span class="fw-bold fs-6">Ongoing</span>
<span class="fa-calendar-alt"></span>2024</div>
<div class="list-group">
  <a href="/index.php?series=naruto&episode=1">Naruto Episode 1 <span class="text-muted">2 hari lalu</span></a>
  <a href="/index.php?series=naruto&episode=2">Naruto Episode 2 <span class="text-muted">1 hari lalu</span></a>
</div></body></html>`

function mockHttp(handler: (url: string) => string) {
  return Layer.succeed(
    Http,
    Http.of({
      html: url => Effect.succeed(handler(url)),
      form: () => Effect.succeed({ data: 'eA==' }),
      formText: () => Effect.succeed(''),
      text: () => Effect.succeed({ status: 200, text: '{}', headers: {} }),
      binary: () => Effect.succeed(null),
      probe: () => Effect.succeed(null),
    }),
  )
}

describe('source effect migration', () => {
  test('ylnime detail returns parsed episodes through the Http service', async () => {
    const detail = await Effect.runPromise(
      ylnime.detailFresh('naruto').pipe(Effect.provide(mockHttp(() => YLNIME_DETAIL_HTML))),
    )
    expect(detail?.title).toBe('Naruto')
    expect(detail?.status).toBe('Ongoing')
    expect(detail?.episodes.map(episode => episode.slug)).toEqual(['naruto@1', 'naruto@2'])
  })

  test('ylnime resolves a direct mirror without touching the network', async () => {
    const mirror = await Effect.runPromise(
      ylnime.resolveMirror('https://cdn.example/v.mp4').pipe(Effect.provide(mockHttp(() => ''))),
    )
    expect(mirror).toBe('https://cdn.example/v.mp4')
  })

  test('ylnime rejects a non http mirror', async () => {
    const mirror = await Effect.runPromise(
      ylnime.resolveMirror('not-a-url').pipe(Effect.provide(mockHttp(() => ''))),
    )
    expect(mirror).toBeNull()
  })

  test('ylnime list parses cards from the rendered page', async () => {
    const html = `<html><body><div class="card"><a href="/?series=bleach">Bleach</a></div></body></html>`
    const list = await Effect.runPromise(ylnime.ongoingFresh(1).pipe(Effect.provide(mockHttp(() => html))))
    expect(list.anime.map(card => card.slug)).toEqual(['bleach'])
  })

  test('ylnime decodes streams wrapped in ylBuka', () => {
    const html = `<html><body><script>
      const streams = ylBuka([{"reso":"720p","link":"~NHBtLjExcGUvZWxwbWF4ZS5uZGMvLzpzcHR0aA==","provide":871,"id":697582}]);
    </script></body></html>`
    const streams = parseStreams(cheerio.load(html))
    expect(streams.map(stream => ({ reso: stream.reso, link: stream.link }))).toEqual([
      { reso: '720p', link: 'https://cdn.example/ep11.mp4' },
    ])
  })

  test('ylnime still parses plain stream arrays', () => {
    const html = `<html><body><script>
      const streams = [{"reso":"480p","link":"https://cdn.example/ep12.mp4"}];
    </script></body></html>`
    const streams = parseStreams(cheerio.load(html))
    expect(streams).toEqual([{ reso: '480p', link: 'https://cdn.example/ep12.mp4' }])
  })

  test('otakudesu detail maps info fields into the scraped shape', async () => {
    const html = `<html><body><div class="jdlrx"><h1>One Piece</h1></div>
      <div class="infozingle"><p><span>Judul: One Piece</span></p><p><span>Status: Ongoing</span></p>
      <p><span>Japanese: ワンピース</span></p></div>
      <div class="episodelist"><ul><li><a href="/episode/one-piece-episode-1/">Episode 1</a><span class="zeebr">1 hari lalu</span></li></ul></div>
      </body></html>`
    const detail = await Effect.runPromise(
      otakudesu.detailFresh('one-piece').pipe(Effect.provide(mockHttp(() => html))),
    )
    expect(detail?.title).toBe('One Piece')
    expect(detail?.japanese).toBe('ワンピース')
    expect(detail?.status).toBe('Ongoing')
    expect(detail?.episodes.map(episode => episode.slug)).toEqual(['one-piece-episode-1'])
  })

  test('sokuja list derives cards and pagination', async () => {
    await Effect.runPromise(primeBaseUrl('https://x6.sokuja.uk'))
    const html = `<html><body>
      <a class="group block" href="/anime/naruto/"></a>
      <a href="/anime/?status=ongoing&page=4"></a>
      </body></html>`
    const list = await Effect.runPromise(
      sokuja.ongoingFresh(1).pipe(Effect.provide(mockHttp(() => html))),
    )
    expect(list.anime.map(card => card.slug)).toEqual(['naruto'])
    expect(list.totalPages).toBe(4)
  })

  test('animein reads the api payload and maps finished movies', async () => {
    const http = Layer.succeed(
      Http,
      Http.of({
        html: () => Effect.succeed(''),
        form: () => Effect.succeed({}),
        formText: () => Effect.succeed(''),
        text: () =>
          Effect.succeed({
            status: 200,
            text: JSON.stringify({ status: 200, data: { movie: [{ id: '9', title: 'X', status: 'FINISHED' }] } }),
            headers: {},
          }),
        binary: () => Effect.succeed(null),
        probe: () => Effect.succeed(null),
      }),
    )
    const list = await Effect.runPromise(animein.completedFresh(1).pipe(Effect.provide(http)))
    expect(list.anime.map(card => card.slug)).toEqual(['9'])
  })

  test('animein accepts direct servers without episode metadata', async () => {
    const http = Layer.succeed(
      Http,
      Http.of({
        html: () => Effect.succeed(''),
        form: () => Effect.succeed({}),
        formText: () => Effect.succeed(''),
        text: () =>
          Effect.succeed({
            status: 200,
            text: JSON.stringify({
              status: 200,
              data: {
                episode: null,
                server: [
                  {
                    id: '1',
                    type: 'direct',
                    quality: '720p',
                    name: 'RAPSODI',
                    link: 'https://storages.animein.net/episode-1.mp4',
                  },
                ],
              },
            }),
            headers: {},
          }),
        binary: () => Effect.succeed(null),
        probe: () => Effect.succeed(null),
      }),
    )
    const episode = await Effect.runPromise(
      animein.episodeFresh('5897-episode-1-305511').pipe(Effect.provide(http)),
    )
    expect(episode?.title).toBe('Episode 1')
    expect(episode?.mirrors.map(mirror => mirror.quality)).toEqual(['720p'])
    const sealed = episode?.mirrors[0]?.sources[0]?.dataContent ?? ''
    expect(await decodeSourceRef(sealed)).toBe('animein:https://storages.animein.net/episode-1.mp4')
  })

  test('animein parses decimal episode indices', async () => {
    const http = Layer.succeed(
      Http,
      Http.of({
        html: () => Effect.succeed(''),
        form: () => Effect.succeed({}),
        formText: () => Effect.succeed(''),
        text: () =>
          Effect.succeed({
            status: 200,
            text: JSON.stringify({
              status: 200,
              data: {
                episode: { id: '321290', index: '0.1', title: '' },
                server: [
                  {
                    id: '2',
                    type: 'direct',
                    quality: '1080p',
                    name: 'RAPSODI',
                    link: 'https://storages.animein.net/episode-0.1.mp4',
                  },
                ],
              },
            }),
            headers: {},
          }),
        binary: () => Effect.succeed(null),
        probe: () => Effect.succeed(null),
      }),
    )
    const episode = await Effect.runPromise(
      animein.episodeFresh('6541-episode-0.1-321290').pipe(Effect.provide(http)),
    )
    expect(episode?.title).toBe('Episode 0.1')
    expect(episode?.mirrors.map(mirror => mirror.quality)).toEqual(['1080p'])
  })

  test('nakanime surfaces upstream scrape failures', async () => {
    const error = new NetError({
      host: 'anime.nakanime.my.id',
      status: 502,
      message: 'HTTP 502',
      retryAfterMs: 0,
    })
    const http = Layer.succeed(
      Http,
      Http.of({
        html: () => Effect.succeed(''),
        form: () => Effect.succeed({}),
        formText: () => Effect.succeed(''),
        text: () => Effect.fail(error),
        binary: () => Effect.succeed(null),
        probe: () => Effect.succeed(null),
      }),
    )
    await expect(
      Effect.runPromise(nakanime.episodeFresh('chainsaw-man-episode-1').pipe(Effect.provide(http))),
    ).rejects.toBe(error)
  })

  test('nakanime detail keeps only series episodes', async () => {
    const http = Layer.succeed(
      Http,
      Http.of({
        html: () => Effect.succeed(''),
        form: () => Effect.succeed({}),
        formText: () => Effect.succeed(''),
        text: () =>
          Effect.succeed({
            status: 200,
            text: JSON.stringify({
              data: {
                title: 'Naruto',
                slug: 'naruto',
                info: ['Status: Ongoing', 'Released: 2002'],
                episodes: [
                  { title: 'Naruto Episode 1', slug: 'naruto-episode-1' },
                  { title: 'Naruto Episode 2', slug: 'naruto-episode-2' },
                ],
              },
            }),
            headers: {},
          }),
        binary: () => Effect.succeed(null),
        probe: () => Effect.succeed(null),
      }),
    )
    const detail = await Effect.runPromise(nakanime.detailFresh('naruto').pipe(Effect.provide(http)))
    expect(detail?.title).toBe('Naruto')
    expect(detail?.status).toBe('Ongoing')
    expect(detail?.episodes.map(episode => episode.slug)).toEqual(['naruto-episode-1', 'naruto-episode-2'])
  })

  test('astronime normalizes unicode series slugs to ascii', async () => {
    const listHtml = `<html><body>
      <article class="animpost"><div class="animposx"><a href="https://astronime.com/anime/bang-dream-yume∞mita/"></a></div></article>
      </body></html>`
    const list = await Effect.runPromise(
      astronime.ongoingFresh(1).pipe(Effect.provide(mockHttp(() => listHtml))),
    )
    expect(list.anime.map(card => card.slug)).toEqual(['bang-dream-yume-mita'])

    const detailHtml = `<html><body>
      <h1 class="entry-title">BanG Dream! Yume∞Mita Sub Indo</h1>
      <div class="alternati"><span>Ongoing</span><span></span><span>2025</span></div>
      <div class="epsleft"><div class="lchx"><a href="https://astronime.com/bang-dream-yume∞mita-episode-13-end/">BanG Dream! Yume∞Mita Episode 13 End Sub Indo</a></div><span class="date">1 hari lalu</span></div>
      </body></html>`
    const episodeHtml = `<html><body>
      <h1 class="entry-title">BanG Dream! Yume∞Mita Episode 13 End Sub Indo</h1>
      <a href="https://astronime.com/anime/bang-dream-yume∞mita/">BanG Dream! Yume∞Mita</a>
      </body></html>`
    const requested: string[] = []
    const http = Layer.succeed(
      Http,
      Http.of({
        html: (url: string) => {
          requested.push(url)
          return Effect.succeed(url.includes('episode-13-end') ? episodeHtml : detailHtml)
        },
        form: () => Effect.succeed({}),
        formText: () => Effect.succeed(''),
        text: () => Effect.succeed(null),
        binary: () => Effect.succeed(null),
        probe: () => Effect.succeed(null),
      }),
    )
    const detail = await Effect.runPromise(
      astronime.detailFresh('bang-dream-yume-mita').pipe(Effect.provide(http)),
    )
    expect(detail?.title).toBe('BanG Dream! Yume∞Mita')
    expect(detail?.episodes.map(episode => episode.slug)).toEqual(['bang-dream-yume∞mita-episode-13-end'])
    expect(requested.at(-1)).toBe('https://astronime.com/anime/bang-dream-yume-mita/')

    const episode = await Effect.runPromise(
      astronime.episodeFresh('bang-dream-yume∞mita-episode-13-end').pipe(Effect.provide(http)),
    )
    expect(episode?.title).toBe('BanG Dream! Yume∞Mita Episode 13 End')
    expect(episode?.animeSlug).toBe('bang-dream-yume-mita')
    expect(requested.at(-1)).toBe('https://astronime.com/bang-dream-yume∞mita-episode-13-end/')
  })

  test('every source exposes the effect based contract', () => {
    for (const source of [ylnime, otakudesu, animein, nakanime, sokuja, astronime]) {
      expect(typeof source.detailFresh).toBe('function')
      expect(typeof source.episodeFresh).toBe('function')
      expect(typeof source.resolveMirror).toBe('function')
    }
  })
})
