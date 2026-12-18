import { type IDBPDatabase, openDB } from 'idb'
import type { WatchProgress, WatchProgressStatus } from '@/shared/types/player'

export type { WatchProgress, WatchProgressStatus } from '@/shared/types/player'

const DB_NAME = 'nimeplay'
const DB_VERSION = 3
const COMPLETED_PROGRESS_THRESHOLD = 0.85

let dbPromise: Promise<IDBPDatabase> | null = null

const BASE_STORES = ['progress', 'prefs']
const LEGACY_V2_STORES = ['jikan', 'animeDetail', 'jikanData', 'skipTimes']

export type ProgressChange =
  | { type: 'upsert'; item: WatchProgress }
  | { type: 'remove'; malId: number }
  | { type: 'remove-episode'; malId: number; episodeNumber: number }
  | { type: 'clear' }

const progressListeners = new Set<(change: ProgressChange) => void>()
const remoteProgressListeners = new Set<() => void>()

export function subscribeProgressChanges(listener: (change: ProgressChange) => void): () => void {
  progressListeners.add(listener)
  return () => progressListeners.delete(listener)
}

export function subscribeRemoteProgress(listener: () => void): () => void {
  remoteProgressListeners.add(listener)
  return () => remoteProgressListeners.delete(listener)
}

function notifyProgress(change: ProgressChange): void {
  for (const listener of progressListeners) listener(change)
}

function notifyRemoteProgress(): void {
  for (const listener of remoteProgressListeners) listener()
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof indexedDB !== 'undefined'
}

function ensureStores(db: IDBPDatabase, stores: string[]): void {
  for (const store of stores) if (!db.objectStoreNames.contains(store)) db.createObjectStore(store)
}

function dropStores(db: IDBPDatabase, stores: string[]): void {
  for (const store of stores) if (db.objectStoreNames.contains(store)) db.deleteObjectStore(store)
}

function upgrade(db: IDBPDatabase, oldVersion: number): void {
  ensureStores(db, BASE_STORES)
  if (oldVersion < 2) dropStores(db, LEGACY_V2_STORES)
  if (oldVersion < 3) {
    dropStores(db, ['progress'])
    db.createObjectStore('progress')
  }
}

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) dbPromise = openDB(DB_NAME, DB_VERSION, { upgrade })
  return dbPromise
}

export async function getAutoSkip(): Promise<boolean> {
  if (!isBrowser()) return false
  try {
    const db = await getDb()
    return (await db.get('prefs', 'autoskip')) === '1'
  } catch {
    return false
  }
}

export async function setAutoSkip(value: boolean): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  await db.put('prefs', value ? '1' : '0', 'autoskip')
}

export function progressKey(malId: number, episodeNumber: number): string {
  return `${malId}:${episodeNumber}`
}

export async function markWatched(key: string, data: Omit<WatchProgress, 'updatedAt'>): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  const item: WatchProgress = {
    ...data,
    currentTime: Math.max(data.currentTime, data.duration),
    duration: Math.max(data.duration, 1),
    updatedAt: Date.now(),
  }
  await db.put('progress', item, key)
  notifyProgress({ type: 'upsert', item })
}

export async function saveProgress(key: string, data: Omit<WatchProgress, 'updatedAt'>): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  const item: WatchProgress = { ...data, updatedAt: Date.now() }
  await db.put('progress', item, key)
  notifyProgress({ type: 'upsert', item })
}

export async function getProgress(key: string): Promise<WatchProgress | null> {
  if (!isBrowser()) return null
  try {
    const db = await getDb()
    return (await db.get('progress', key)) ?? null
  } catch {
    return null
  }
}

export async function getAllProgress(): Promise<WatchProgress[]> {
  if (!isBrowser()) return []
  try {
    const db = await getDb()
    const all = await db.getAll('progress')
    return all.toSorted((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

function getProgressRatio(progress: Pick<WatchProgress, 'currentTime' | 'duration'> | null): number {
  if (!progress?.duration || progress.duration <= 0) return 0
  return Math.min(progress.currentTime / progress.duration, 1)
}

export function statusFromRatio(ratio: number): WatchProgressStatus {
  if (ratio >= COMPLETED_PROGRESS_THRESHOLD) return 'completed'
  if (ratio > 0) return 'in_progress'
  return 'unstarted'
}

export function episodeOpacity(ratio: number): number {
  if (ratio <= 0) return 1
  return Math.max(0.5, 1 - ratio * 0.5)
}

async function getProgressStatus(
  progress: Pick<WatchProgress, 'currentTime' | 'duration'> | string | null,
): Promise<WatchProgressStatus> {
  const actual = typeof progress === 'string' ? await getProgress(progress) : progress
  return statusFromRatio(getProgressRatio(actual))
}

function parseProgressKey(key: string): { malId: number; episodeNumber: number } | null {
  const separator = key.indexOf(':')
  if (separator <= 0) return null
  const malId = Number(key.slice(0, separator))
  const episodeNumber = Number(key.slice(separator + 1))
  if (!Number.isInteger(malId) || malId <= 0 || !Number.isInteger(episodeNumber) || episodeNumber <= 0) return null
  return { malId, episodeNumber }
}

export async function applyRemoteLatestProgress(
  items: WatchProgress[],
  preserve: Set<string>,
  preserveMalIds: Set<number> = new Set(),
): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  const remote = new Map<number, WatchProgress>()
  for (const item of items) {
    const current = remote.get(item.malId)
    if (
      !current ||
      item.episodeNumber > current.episodeNumber ||
      (item.episodeNumber === current.episodeNumber && item.updatedAt > current.updatedAt)
    ) {
      remote.set(item.malId, item)
    }
  }
  const keys = await db.getAllKeys('progress')
  for (const key of keys) {
    if (typeof key !== 'string') continue
    const parsed = parseProgressKey(key)
    if (!parsed || preserve.has(key) || preserveMalIds.has(parsed.malId)) continue
    const latest = remote.get(parsed.malId)
    if (!latest || parsed.episodeNumber > latest.episodeNumber) await db.delete('progress', key)
  }
  for (const [malId, item] of remote) {
    if (preserveMalIds.has(malId)) continue
    const key = progressKey(item.malId, item.episodeNumber)
    if (preserve.has(key)) continue
    await db.put('progress', item, key)
  }
  notifyRemoteProgress()
}

export async function applyRemoteAnimeProgress(
  malId: number,
  items: WatchProgress[],
  preserve: Set<string>,
): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  const remote = new Map<string, WatchProgress>()
  for (const item of items) {
    if (item.malId !== malId) continue
    remote.set(progressKey(item.malId, item.episodeNumber), item)
  }
  const prefix = `${malId}:`
  const keys = await db.getAllKeys('progress')
  for (const key of keys) {
    if (typeof key !== 'string' || !key.startsWith(prefix)) continue
    if (preserve.has(key) || remote.has(key)) continue
    await db.delete('progress', key)
  }
  for (const [key, item] of remote) {
    if (preserve.has(key)) continue
    await db.put('progress', item, key)
  }
  notifyRemoteProgress()
}

export function selectLatestEpisodeProgress(items: WatchProgress[]): WatchProgress[] {
  const selected = new Map<number, WatchProgress>()
  for (const item of items) {
    if (!item.duration || item.duration <= 0) continue
    const current = selected.get(item.malId)
    if (
      !current ||
      item.episodeNumber > current.episodeNumber ||
      (item.episodeNumber === current.episodeNumber && item.updatedAt > current.updatedAt)
    ) {
      selected.set(item.malId, item)
    }
  }
  return [...selected.values()].toSorted((a, b) => b.updatedAt - a.updatedAt)
}

export async function getContinueWatching(): Promise<WatchProgress[]> {
  return selectLatestEpisodeProgress(await getAllProgress())
}

export async function getEpisodeStatus(key: string): Promise<WatchProgressStatus> {
  return getProgressStatus(await getProgress(key))
}

export async function getEpisodeProgressMap(malId: number): Promise<Record<string, number>> {
  if (!isBrowser()) return {}
  try {
    const all = await getAllProgress()
    const map: Record<string, number> = {}
    for (const p of all) {
      if (p.malId !== malId) continue
      map[progressKey(p.malId, p.episodeNumber)] = getProgressRatio(p)
    }
    return map
  } catch {
    return {}
  }
}

export async function removeEpisodeProgress(malId: number, episodeNumber: number): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  await db.delete('progress', progressKey(malId, episodeNumber))
  notifyProgress({ type: 'remove-episode', malId, episodeNumber })
}

export async function removeAnimeProgress(malId: number): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  const keys = await db.getAllKeys('progress')
  const prefix = `${malId}:`
  await Promise.all(
    keys.filter(key => typeof key === 'string' && key.startsWith(prefix)).map(key => db.delete('progress', key)),
  )
  notifyProgress({ type: 'remove', malId })
}

export async function clearAllProgress(): Promise<void> {
  if (!isBrowser()) return
  const db = await getDb()
  await db.clear('progress')
  notifyProgress({ type: 'clear' })
}
