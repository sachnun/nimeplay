import './database'
import { describe, expect, test } from 'bun:test'
import { sql } from 'drizzle-orm'
import {
  anime,
  animeGenres,
  animeSources,
  characters,
  episodes,
  genres,
  jobs,
} from '../src/lib/server/database/schema'
import { db, resultRows } from '../src/lib/server/utils/db'
import { listAnimePage } from '../src/lib/server/utils/db/queries/catalog'
import { getAnimeDetail } from '../src/lib/server/utils/db/queries/detail'
import { getGenreAnimePage, getGenreList } from '../src/lib/server/utils/db/queries/genres'
import { searchAnime } from '../src/lib/server/utils/db/queries/search'
import { getAppState, setAppState } from '../src/lib/server/utils/jobs/refresh/state'
import { refreshSearchDoc } from '../src/lib/server/utils/jobs/refresh/persist'
import { claim, complete } from '../src/lib/server/utils/jobs/queue'

const MAL_ID = 52991

async function seedCatalog() {
  const [genre] = await db().insert(genres).values({ slug: 'action', name: 'Action' }).returning()
  const [row] = await db()
    .insert(anime)
    .values({
      malId: MAL_ID,
      title: 'Sousou no Frieren',
      synopsis: 'Frieren the elf mage walks on.',
      rating: 9.3,
      status: 'ONGOING',
      type: 'TV',
      season: 'fall',
      year: 2023,
      studio: 'Madhouse',
      episodeCount: 28,
      latestEpisode: 28,
      latestEpisodeAt: new Date(),
      extra: { titles: ['Frieren: Beyond Journey’s End'], episodeTotal: 28 },
    })
    .returning()
  await db().insert(animeGenres).values({ animeId: row.id, genreId: genre.id })
  await db()
    .insert(characters)
    .values({ animeId: row.id, name: 'Frieren', role: 'Main', voiceActorName: 'Atsumi Tanezaki' })
  const [source] = await db()
    .insert(animeSources)
    .values({ animeId: row.id, source: 'otakudesu', slug: 'frieren' })
    .returning()
  await db()
    .insert(episodes)
    .values([
      { sourceId: source.id, slug: 'otakudesu:frieren-1', number: 1, title: 'Episode 1', releaseDate: '2023-09-29' },
      { sourceId: source.id, slug: 'otakudesu:frieren-2', number: 2, title: 'Episode 2', releaseDate: '2023-10-06' },
    ])
  await refreshSearchDoc(row.id)
  return { animeId: row.id, sourceId: source.id }
}

describe('migrations', () => {
  test('applies every migration file', async () => {
    const rows = resultRows<{ name: string }>(
      await db().execute(sql`select table_name as name from information_schema.tables where table_schema = 'public'`),
    )
    expect(rows.map(row => row.name).toSorted()).toEqual(
      ['anime', 'anime_genres', 'anime_sources', 'app_state', 'characters', 'episodes', 'genres', 'jobs', 'media'].toSorted(),
    )
  })

  test('loads the pg_trgm extension', async () => {
    const [row] = resultRows<{ sim: number }>(await db().execute(sql`select similarity('frieren', 'frieren') as sim`))
    expect(row?.sim).toBe(1)
  })

  test('runs the queue claim and release query', async () => {
    await db().insert(jobs).values({ type: 'anime.refresh', payload: { slug: 'otakudesu:a' } })
    const picked = await claim('smoke-worker', 5)
    expect(picked.map(job => job.type)).toEqual(['anime.refresh'])
    const [job] = picked
    if (!job) throw new Error('expected a claimed job')
    await complete(job.id)
    const [row] = resultRows<{ status: string }>(await db().execute(sql`select status from jobs where id = ${job.id}`))
    expect(row?.status).toBe('done')
  })
})

describe('catalog', () => {
  test('lists ongoing anime with episode count and season label', async () => {
    await seedCatalog()
    const page = await listAnimePage('ONGOING', 1)
    expect(page.totalPages).toBe(1)
    expect(page.anime).toHaveLength(1)
    expect(page.anime[0]).toMatchObject({
      malId: MAL_ID,
      title: 'Sousou no Frieren',
      episode: 'Episode 28',
      date: 'Fall 2023',
      rating: '9.3',
    })
  })

  test('finds anime by full-text and trigram search', async () => {
    await seedCatalog()
    expect((await searchAnime({ query: 'frieren' })).map(result => result.malId)).toContain(MAL_ID)
    const ranked = await searchAnime({ query: 'sousou frieren', genreSlug: 'action' })
    expect(ranked[0]?.malId).toBe(MAL_ID)
    expect(await searchAnime({ query: 'zzzz' })).toHaveLength(0)
  })

  test('returns detail with genres, characters, and deduplicated episodes', async () => {
    await seedCatalog()
    const detail = await getAnimeDetail(MAL_ID)
    expect(detail).not.toBeNull()
    expect(detail?.genres).toEqual([{ name: 'Action', slug: 'action' }])
    expect(detail?.episodes.map(episode => episode.number)).toEqual([1, 2])
    expect(detail?.characters[0]).toMatchObject({ name: 'Frieren', role: 'Main' })
    expect(detail?.season).toBe('Fall 2023')
  })

  test('pages anime by genre', async () => {
    await seedCatalog()
    expect(await getGenreList()).toEqual([{ name: 'Action', slug: 'action' }])
    const page = await getGenreAnimePage('action', 1)
    expect(page?.anime.map(card => card.malId)).toEqual([MAL_ID])
    expect(page?.anime[0]?.genres).toBe('Action')
    expect(await getGenreAnimePage('hentai', 1)).toBeNull()
  })
})

describe('app state', () => {
  test('round-trips values', async () => {
    expect(await getAppState('sync:catalog')).toBeNull()
    await setAppState('sync:catalog', '2026-01-01T00:00:00.000Z')
    expect(await getAppState('sync:catalog')).toBe('2026-01-01T00:00:00.000Z')
  })
})

describe('isolation', () => {
  test('writes stay inside the current test', async () => {
    await db().insert(genres).values({ slug: 'comedy', name: 'Comedy' })
    const rows = resultRows<{ count: number }>(await db().execute(sql`select count(*)::int as count from genres`))
    expect(rows[0]?.count).toBe(1)
  })

  test('starts every test from a clean clone', async () => {
    const rows = resultRows<{ count: number }>(await db().execute(sql`select count(*)::int as count from genres`))
    expect(rows[0]?.count).toBe(0)
  })
})
