import { and, eq, inArray, ne, sql } from 'drizzle-orm'
import type { AnimeCharacter, AnimeDetail, AnimeRelation, Genre } from '@/shared/types'
import { anime, animeGenres, animeRelations, animeSources, characters, episodes, genres } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { resultRows } from '@/server/db/rows'
import { posterSrc } from '@/modules/media/storage'
import { cleanSynopsis } from '@/modules/metadata/synopsis'
import { sourceRank } from '@/modules/sources/registry'
import { CATALOG_READY, formatSeason } from '@/modules/catalog/shared'

interface AnimeRecord {
  id: number
  malId: number
  title: string
  posterKey: string | null
  synopsis: string | null
  rating: number | null
  season: string | null
  year: number | null
  status: string | null
  type: string | null
  studio: string | null
  genres: Genre[]
  characters: RawCharacter[]
  episodes: RawEpisode[]
}

interface RawCharacter {
  name: string
  role: string | null
  imageKey: string | null
  voiceActorName: string | null
  voiceActorKey: string | null
}

interface RawEpisode {
  number: number
  releaseLabel: string | null
  source: string
}

async function getAnimeByMalId(malId: number): Promise<AnimeRecord | null> {
  const rows = resultRows<AnimeRecord>(
    await db().execute(sql`
      select
        ${anime.id} as id,
        ${anime.malId} as "malId",
        coalesce(${anime.title}, '') as title,
        ${anime.posterKey} as "posterKey",
        ${anime.synopsis} as synopsis,
        ${anime.rating} as rating,
        ${anime.season} as season,
        ${anime.year} as year,
        ${anime.status} as status,
        ${anime.type} as type,
        ${anime.studio} as studio,
        coalesce((
          select json_agg(json_build_object('name', ${genres.name}, 'slug', ${genres.slug}))
          from ${animeGenres}
          inner join ${genres} on ${genres.id} = ${animeGenres.genreId}
          where ${animeGenres.animeId} = ${anime.id}
        ), '[]'::json) as genres,
        coalesce((
          select json_agg(json_build_object(
            'name', ${characters.name},
            'role', ${characters.role},
            'imageKey', ${characters.imageKey},
            'voiceActorName', ${characters.voiceActorName},
            'voiceActorKey', ${characters.voiceActorKey}
          ) order by ${characters.sortOrder})
          from ${characters}
          where ${characters.animeId} = ${anime.id}
        ), '[]'::json) as characters,
        coalesce((
          select json_agg(json_build_object(
            'number', ${episodes.number},
            'releaseLabel', ${episodes.releaseLabel},
            'source', ${animeSources.source}
          ))
          from ${episodes}
          inner join ${animeSources} on ${animeSources.id} = ${episodes.sourceId}
          where ${animeSources.animeId} = ${anime.id}
        ), '[]'::json) as episodes
      from ${anime}
      where ${anime.malId} = ${malId} and ${CATALOG_READY}
      limit 1
    `),
  )
  return rows[0] ?? null
}

export interface AnimeSummary {
  malId: number
  title: string
  thumbnail: string
}

export async function getAnimeSummaries(malIds: number[]): Promise<AnimeSummary[]> {
  const ids = [...new Set(malIds)].filter(id => Number.isInteger(id) && id > 0)
  if (ids.length === 0) return []
  const rows = await db()
    .select({
      malId: anime.malId,
      title: sql<string>`coalesce(${anime.title}, '')`,
      posterKey: anime.posterKey,
    })
    .from(anime)
    .where(and(inArray(anime.malId, ids), CATALOG_READY))
  return rows.map(row => ({ malId: row.malId, title: row.title, thumbnail: posterSrc(row.posterKey) }))
}

async function getAnimeRelations(animeId: number, malId: number): Promise<AnimeRelation[]> {
  const rows = await db()
    .select({
      malId: anime.malId,
      title: sql<string>`coalesce(${anime.title}, '')`,
      posterKey: anime.posterKey,
      relation: animeRelations.relation,
    })
    .from(animeRelations)
    .innerJoin(anime, eq(anime.malId, animeRelations.relatedMalId))
    .where(and(eq(animeRelations.animeId, animeId), ne(animeRelations.relatedMalId, malId), CATALOG_READY))
    .orderBy(
      sql`case ${animeRelations.relation} when 'prequel' then 0 when 'sequel' then 1 else 2 end`,
      animeRelations.id,
    )
  return rows.map(row => ({
    malId: row.malId,
    title: row.title,
    thumbnail: posterSrc(row.posterKey),
    relation: row.relation,
  }))
}

export async function getAnimeDetail(malId: number): Promise<AnimeDetail | null> {
  const row = await getAnimeByMalId(malId)
  if (!row) return null

  const episodeByNumber = new Map<number, { number: number; date: string }>()
  const chosenPriority = new Map<number, number>()
  for (const entry of row.episodes) {
    const priority = sourceRank(entry.source)
    const current = chosenPriority.get(entry.number)
    if (current === undefined || priority < current) {
      chosenPriority.set(entry.number, priority)
      episodeByNumber.set(entry.number, { number: entry.number, date: entry.releaseLabel ?? '' })
    }
  }
  const episodeRows = [...episodeByNumber.values()].toSorted((a, b) => a.number - b.number)
  const characterRows: AnimeCharacter[] = row.characters.map(entry => ({
    name: entry.name,
    imageUrl: posterSrc(entry.imageKey),
    role: entry.role === 'Main' ? 'Main' : 'Supporting',
    voiceActor: entry.voiceActorName
      ? { name: entry.voiceActorName, imageUrl: posterSrc(entry.voiceActorKey) }
      : undefined,
  }))

  return {
    malId: row.malId,
    title: row.title,
    japanese: '',
    score: row.rating != null ? String(row.rating) : '',
    producer: '',
    type: row.type ?? '',
    status: row.status === 'COMPLETED' ? 'Completed' : 'Ongoing',
    totalEpisode: String(episodeRows.length),
    duration: '',
    releaseDate: '',
    studio: row.studio ?? '',
    genres: row.genres,
    thumbnail: posterSrc(row.posterKey),
    synopsis: cleanSynopsis(row.synopsis ?? ''),
    season: formatSeason(row.season, row.year),
    episodes: episodeRows,
    characters: characterRows,
    relations: await getAnimeRelations(row.id, row.malId),
  }
}
