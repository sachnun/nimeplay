import { and, eq, inArray, sql } from 'drizzle-orm'
import type { AnimeSourceRow } from '@/server/db/schema'
import { anime, animeGenres, animeSources, characters, genres } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { resultRows } from '@/server/db/rows'
import { warn } from '@/server/logger'
import { fetchMalAnime } from '@/modules/metadata/lookup'
import { translateSynopsis } from '@/modules/metadata/synopsis'
import { normalizeTitleKey } from '@/modules/metadata/title'
import type { MalAnime } from '@/modules/metadata/types'
import { isValidMediaKey, type MediaRef, mediaRef } from '@/modules/media/object-storage'
import { ingestMedia } from '@/modules/media/ingest'
import { chunkValues } from '@/shared/utils/chunk'
import { saveAnimeRelations } from './relation-persistence'

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export async function recordMetadataFailure(sourceRowId: number, slug: string, message: string): Promise<void> {
  warn(`[metadata] failed ${slug}`, { error: message })
  await db()
    .update(animeSources)
    .set({
      metadataState: 'unresolved',
      metadataAttempts: sql`${animeSources.metadataAttempts} + 1`,
      metadataCheckedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(animeSources.id, sourceRowId))
}

export async function getSourceRow(sourceId: string, vendorSlug: string): Promise<AnimeSourceRow | null> {
  const [row] = await db()
    .select()
    .from(animeSources)
    .where(and(eq(animeSources.source, sourceId), eq(animeSources.slug, vendorSlug)))
    .limit(1)
  return row ?? null
}

async function syncGenres(animeId: number, names: string[]) {
  if (names.length === 0) return

  const rows = names.map(name => ({ slug: slugify(name), name }))
  const wantedSlugs = [...new Set(rows.map(row => row.slug))]

  const client = db()
  for (const chunk of chunkValues(rows, 30)) {
    await client.insert(genres).values(chunk).onConflictDoNothing()
  }
  const stored = await db()
    .select({ id: genres.id, slug: genres.slug })
    .from(genres)
    .where(inArray(genres.slug, wantedSlugs))
  const bySlug = new Map(stored.map(genre => [genre.slug, genre.id]))

  const links = rows
    .map(row => bySlug.get(row.slug))
    .filter((id): id is number => id !== undefined)
    .map(id => ({ animeId, genreId: id }))

  await client.delete(animeGenres).where(eq(animeGenres.animeId, animeId))
  for (const chunk of chunkValues(links, 30)) {
    await client.insert(animeGenres).values(chunk).onConflictDoNothing()
  }
}

export async function upsertCanonicalAnime(mal: MalAnime): Promise<number> {
  const posterRef = mediaRef(mal.poster, 'posters')
  const characterRefs = mal.characters.map(c => mediaRef(c.imageUrl, 'characters'))
  const refs = [posterRef, ...characterRefs].filter((ref): ref is MediaRef => ref !== null && isValidMediaKey(ref.key))
  const mediaKeys = await ingestMedia(refs)
  const imageKey = (ref: MediaRef | null): string | null => (ref ? (mediaKeys.get(ref.sourceUrl) ?? null) : null)

  const posterKey = imageKey(posterRef)
  const synopsisOriginal = mal.synopsis
  const synopsisTranslated = await translateSynopsis(synopsisOriginal)
  const values: typeof anime.$inferInsert = {
    malId: mal.malId,
    ...(mal.title ? { title: mal.title } : {}),
    ...(mal.type ? { type: mal.type } : {}),
    synopsis: synopsisTranslated ?? synopsisOriginal,
    ...(posterKey ? { posterKey } : {}),
    rating: mal.score,
    rank: mal.rank,
    popularity: mal.popularity,
    ...(mal.status ? { status: mal.status } : {}),
    season: mal.season,
    year: mal.year,
    day: mal.day,
    trailerId: mal.trailerId,
    studio: mal.studio,
    extra: {
      episodeTotal: mal.episodeTotal,
      titles: mal.titles,
      synopsisOriginal,
      ...(synopsisTranslated ? { synopsisLang: 'id' } : {}),
    },
    metadataSyncedAt: new Date(),
    updatedAt: new Date(),
  }

  const [row] = await db()
    .insert(anime)
    .values(values)
    .onConflictDoUpdate({
      target: anime.malId,
      set:
        mal.status === 'COMPLETED' && mal.episodeTotal != null
          ? {
              ...values,
              status: sql`case when ${anime.episodeCount} >= ${mal.episodeTotal} then 'COMPLETED' else 'ONGOING' end`,
            }
          : values,
    })
    .returning({ id: anime.id })
  const animeId = row?.id
  if (animeId === undefined) throw new Error('anime upsert returned no row')

  const characterRows = mal.characters.map((c, index) => ({
    animeId,
    malId: null,
    name: c.name,
    role: c.role,
    imageKey: imageKey(characterRefs[index] ?? null),
    voiceActorName: c.voiceActor?.name ?? null,
    voiceActorKey: null,
    sortOrder: index,
  }))

  await db().delete(characters).where(eq(characters.animeId, animeId))
  for (const chunk of chunkValues(characterRows, 50)) {
    await db().insert(characters).values(chunk).onConflictDoNothing()
  }
  await syncGenres(animeId, mal.genres)
  await saveAnimeRelations(animeId, mal.malId, mal.relations)
  return animeId
}

export async function findAnimeIdByTitle(title: string): Promise<number | null> {
  const key = normalizeTitleKey(title)
  if (!key) return null
  const result = await db().execute(sql`
    select id from anime
    where regexp_replace(lower(title), '[^a-z0-9]+', '', 'g') = ${key}
       or exists (
         select 1 from jsonb_array_elements_text(coalesce(extra->'titles', '[]'::jsonb)) as t(value)
         where regexp_replace(lower(t.value), '[^a-z0-9]+', '', 'g') = ${key}
       )
    limit 1`)
  return resultRows<{ id: number }>(result)[0]?.id ?? null
}

export async function linkSource(sourceRowId: number, animeId: number): Promise<void> {
  await db()
    .update(animeSources)
    .set({
      animeId,
      metadataState: 'linked',
      metadataCheckedAt: new Date(),
      metadataSyncedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(animeSources.id, sourceRowId))
}

export async function getAnimeSyncState(
  animeId: number,
): Promise<{ status: string | null; metadataSyncedAt: Date | null } | null> {
  const [row] = await db()
    .select({ status: anime.status, metadataSyncedAt: anime.metadataSyncedAt })
    .from(anime)
    .where(eq(anime.id, animeId))
    .limit(1)
  return row ?? null
}

export async function unlinkSource(sourceRowId: number): Promise<void> {
  await db()
    .update(animeSources)
    .set({
      animeId: null,
      metadataState: 'unresolved',
      metadataSyncedAt: null,
      metadataCheckedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(animeSources.id, sourceRowId))
}

export async function refreshCanonicalMetadata(animeId: number): Promise<boolean> {
  const [row] = await db().select({ malId: anime.malId }).from(anime).where(eq(anime.id, animeId)).limit(1)
  if (!row) return false
  const mal = await fetchMalAnime(row.malId)
  if (!mal) return false
  await upsertCanonicalAnime(mal)
  return true
}
