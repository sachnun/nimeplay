import { cache } from 'react'
import { authSession } from '@/server/auth/server'
import { loadAnimeProgress, loadProgress } from '@/modules/progress/store'
import type { ProgressSeed } from '@/shared/progress'

const currentUserId = cache(async (): Promise<string | null> => {
  try {
    const session = await authSession()
    return session?.user?.id ?? null
  } catch {
    return null
  }
})

export const getSessionProgress = cache(async (): Promise<ProgressSeed | null> => {
  const userId = await currentUserId()
  if (!userId) return null
  try {
    const result = await loadProgress(userId, null)
    if (result.status !== 'data') return null
    return { userId, items: result.data, etag: result.etag }
  } catch {
    return null
  }
})

export const getSessionAnimeProgress = cache(async (malId: number): Promise<ProgressSeed | null> => {
  const userId = await currentUserId()
  if (!userId) return null
  try {
    const result = await loadAnimeProgress(userId, malId, null)
    if (result.status !== 'data') return null
    return { userId, items: result.data, etag: result.etag, malId }
  } catch {
    return null
  }
})
