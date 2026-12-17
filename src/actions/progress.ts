'use server'

import { authSession } from '@/server/auth/server'
import {
  parseProgressEpisodeRemovals,
  parseProgressItems,
  parseProgressRemovals,
  type ProgressEpisodeRef,
} from '@/modules/progress/input'
import {
  clearProgress as clearStoredProgress,
  loadProgress,
  removeEpisodeProgress as removeStoredEpisodeProgress,
  removeProgress as removeStoredProgress,
  saveProgress as saveStoredProgress,
} from '@/modules/progress/store'
import type { ProgressLoadResult } from '@/shared/progress'
import type { WatchProgress } from '@/shared/types/player'

async function currentUserId(): Promise<string> {
  const session = await authSession()
  const userId = session?.user?.id
  if (!userId) throw new Error('Unauthorized')
  return userId
}

export async function readProgress(etag?: string | null): Promise<ProgressLoadResult> {
  const previous = typeof etag === 'string' && etag.length <= 200 ? etag : null
  const userId = await currentUserId()
  return loadProgress(userId, previous)
}

export async function saveProgress(items: WatchProgress[]): Promise<void> {
  const parsed = parseProgressItems(items)
  const userId = await currentUserId()
  await saveStoredProgress(userId, parsed)
}

export async function removeProgress(malIds: number[]): Promise<void> {
  const parsed = parseProgressRemovals(malIds)
  const userId = await currentUserId()
  await removeStoredProgress(userId, parsed)
}

export async function removeEpisodeProgress(episodes: ProgressEpisodeRef[]): Promise<void> {
  const parsed = parseProgressEpisodeRemovals(episodes)
  const userId = await currentUserId()
  await removeStoredEpisodeProgress(userId, parsed)
}

export async function clearProgress(): Promise<void> {
  const userId = await currentUserId()
  await clearStoredProgress(userId)
}
