import { eq, sql } from 'drizzle-orm'
import { db } from '@/server/db/client'
import { watchProgress } from '@/server/db/schema'

export const LEGACY_PROGRESS_OWNERS: Readonly<Record<string, string>> = {
  'sachnun12@gmail.com': '547b2658-c1a1-442a-a1ce-fc14cee3274d',
  'dvdpardosi@gmail.com': '91561914-db11-4482-94e4-0aa0d00c7561',
}

export async function claimLegacyProgress(userId: string, email: string | null | undefined): Promise<number> {
  const normalized = email?.trim().toLowerCase()
  if (!normalized) return 0
  const legacyUserId = LEGACY_PROGRESS_OWNERS[normalized]
  if (!legacyUserId || legacyUserId === userId) return 0

  return db().transaction(async tx => {
    const rows = await tx.select().from(watchProgress).where(eq(watchProgress.userId, legacyUserId))
    if (rows.length === 0) return 0

    await tx
      .insert(watchProgress)
      .values(rows.map(row => ({ ...row, userId })))
      .onConflictDoUpdate({
        target: [watchProgress.userId, watchProgress.malId, watchProgress.episodeNumber],
        set: {
          currentTime: sql`excluded.current_time`,
          duration: sql`excluded.duration`,
          latestEpisode: sql`excluded.latest_episode`,
          updatedAt: sql`excluded.updated_at`,
        },
        setWhere: sql`excluded.updated_at > ${watchProgress.updatedAt}`,
      })

    await tx.delete(watchProgress).where(eq(watchProgress.userId, legacyUserId))
    return rows.length
  })
}
