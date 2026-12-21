import type { WatchProgress, WatchProgressStatus } from '@/shared/types/player'
import { getDb, isBrowser } from './db'
import { notifyProgress } from './events'
import {
  activeRemoteStore,
  clearRemoteProgress,
  deleteRemoteProgressAnime,
  deleteRemoteProgressItem,
  getRemoteProgressItem,
  isRemote,
  listRemoteProgress,
  setRemoteProgressItem,
} from './remote-progress'
import { getProgressRatio, progressKey, selectLatestEpisodeProgress, statusFromRatio } from './progress-status'

function markedWatchedItem(data: Omit<WatchProgress, 'updatedAt'>): WatchProgress {
  return {
    ...data,
    currentTime: Math.max(data.currentTime, data.duration),
    duration: Math.max(data.duration, 1),
    updatedAt: Date.now(),
  }
}

async function putProgress(key: string, item: WatchProgress): Promise<void> {
  const remoteStore = activeRemoteStore()
  if (remoteStore) {
    await remoteStore.saveProgress([item])
    setRemoteProgressItem(key, item)
    notifyProgress({ type: 'upsert', item })
    return
  }
  if (!isBrowser()) return
  const db = await getDb()
  await db.put('progress', item, key)
  notifyProgress({ type: 'upsert', item })
}

export async function markWatched(key: string, data: Omit<WatchProgress, 'updatedAt'>): Promise<void> {
  await putProgress(key, markedWatchedItem(data))
}

export async function saveProgress(key: string, data: Omit<WatchProgress, 'updatedAt'>): Promise<void> {
  await putProgress(key, { ...data, updatedAt: Date.now() })
}

export async function getProgress(key: string): Promise<WatchProgress | null> {
  if (isRemote()) return getRemoteProgressItem(key)
  if (!isBrowser()) return null
  try {
    const db = await getDb()
    return (await db.get('progress', key)) ?? null
  } catch {
    return null
  }
}

export async function getAllProgress(): Promise<WatchProgress[]> {
  if (isRemote()) return listRemoteProgress().toSorted((a, b) => b.updatedAt - a.updatedAt)
  if (!isBrowser()) return []
  try {
    const db = await getDb()
    const all = await db.getAll('progress')
    return all.toSorted((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

export async function getEpisodeStatus(key: string): Promise<WatchProgressStatus> {
  return statusFromRatio(getProgressRatio(await getProgress(key)))
}

export async function getEpisodeProgressMap(malId: number): Promise<Record<string, number>> {
  if (!isRemote() && !isBrowser()) return {}
  try {
    const all = await getAllProgress()
    const map: Record<string, number> = {}
    for (const progress of all) {
      if (progress.malId !== malId) continue
      map[progressKey(progress.malId, progress.episodeNumber)] = getProgressRatio(progress)
    }
    return map
  } catch {
    return {}
  }
}

export async function getContinueWatching(): Promise<WatchProgress[]> {
  return selectLatestEpisodeProgress(await getAllProgress())
}

export async function removeEpisodeProgress(malId: number, episodeNumber: number): Promise<void> {
  const remoteStore = activeRemoteStore()
  if (remoteStore) {
    await remoteStore.removeEpisodeProgress([{ malId, episodeNumber }])
    deleteRemoteProgressItem(progressKey(malId, episodeNumber))
    notifyProgress({ type: 'remove-episode', malId, episodeNumber })
    return
  }
  if (!isBrowser()) return
  const db = await getDb()
  await db.delete('progress', progressKey(malId, episodeNumber))
  notifyProgress({ type: 'remove-episode', malId, episodeNumber })
}

export async function removeAnimeProgress(malId: number): Promise<void> {
  const remoteStore = activeRemoteStore()
  if (remoteStore) {
    await remoteStore.removeProgress([malId])
    deleteRemoteProgressAnime(malId)
    notifyProgress({ type: 'remove', malId })
    return
  }
  if (!isBrowser()) return
  const db = await getDb()
  const keys = await db.getAllKeys('progress')
  const prefix = `${malId}:`
  await Promise.all(
    keys.filter(key => typeof key === 'string' && key.startsWith(prefix)).map(key => db.delete('progress', key)),
  )
  notifyProgress({ type: 'remove', malId })
}

async function clearStoredProgress(notify = true): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  await db.clear('progress')
  if (notify) notifyProgress({ type: 'clear' })
}

export function clearLocalProgress(): Promise<void> {
  return clearStoredProgress(false)
}

export async function clearAllProgress(): Promise<void> {
  const remoteStore = activeRemoteStore()
  if (remoteStore) {
    await remoteStore.clearProgress()
    clearRemoteProgress()
    notifyProgress({ type: 'clear' })
    return
  }
  await clearStoredProgress()
}

