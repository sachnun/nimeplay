import { type IDBPDatabase, openDB } from 'idb'
import type { WatchProgress, WatchProgressStatus } from '@/shared/types/player'

export type { WatchProgress, WatchProgressStatus } from '@/shared/types/player'

export interface ProgressRemoteStore {
  saveProgress: (items: WatchProgress[]) => Promise<void>
  removeProgress: (malIds: number[]) => Promise<void>
  removeEpisodeProgress: (episodes: { malId: number; episodeNumber: number }[]) => Promise<void>
  clearProgress: () => Promise<void>
}

const DB_NAME = 'nimeplay'
const DB_VERSION = 3
const COMPLETED_PROGRESS_THRESHOLD = 0.85

let dbPromise: Promise<IDBPDatabase> | null = null
let remoteStore: ProgressRemoteStore | null = null
let remoteProgress = new Map<string, WatchProgress>()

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

function isRemote(): boolean {
  return remoteStore !== null
}

export function setProgressMode(store: ProgressRemoteStore | null): void {
  remoteStore = store
  remoteProgress = new Map()
}

export function clearLocalProgress(): Promise<void> {
  return clearStoredProgress(false)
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

function markedWatchedItem(data: Omit<WatchProgress, 'updatedAt'>): WatchProgress {
  return {
    ...data,
    currentTime: Math.max(data.currentTime, data.duration),
    duration: Math.max(data.duration, 1),
    updatedAt: Date.now(),
  }
}

async function putProgress(key: string, item: WatchProgress): Promise<void> {
  if (remoteStore) {
    await remoteStore.saveProgress([item])
    remoteProgress.set(key, item)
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
  if (isRemote()) return remoteProgress.get(key) ?? null
  if (!isBrowser()) return null
  try {
    const db = await getDb()
    return (await db.get('progress', key)) ?? null
  } catch {
    return null
  }
}

export async function getAllProgress(): Promise<WatchProgress[]> {
  if (isRemote()) return [...remoteProgress.values()].toSorted((a, b) => b.updatedAt - a.updatedAt)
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

export function applyRemoteLatestProgress(items: WatchProgress[]): void {
  if (!isRemote()) return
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
  for (const [key, item] of remoteProgress) {
    const latest = remote.get(item.malId)
    if (!latest || item.episodeNumber > latest.episodeNumber) remoteProgress.delete(key)
  }
  for (const item of remote.values()) remoteProgress.set(progressKey(item.malId, item.episodeNumber), item)
  notifyRemoteProgress()
}

export function applyRemoteAnimeProgress(malId: number, items: WatchProgress[]): void {
  if (!isRemote()) return
  const prefix = `${malId}:`
  for (const key of remoteProgress.keys()) {
    if (key.startsWith(prefix)) remoteProgress.delete(key)
  }
  for (const item of items) {
    if (item.malId === malId) remoteProgress.set(progressKey(item.malId, item.episodeNumber), item)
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
  if (!isRemote() && !isBrowser()) return {}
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
  if (remoteStore) {
    await remoteStore.removeEpisodeProgress([{ malId, episodeNumber }])
    remoteProgress.delete(progressKey(malId, episodeNumber))
    notifyProgress({ type: 'remove-episode', malId, episodeNumber })
    return
  }
  if (!isBrowser()) return
  const db = await getDb()
  await db.delete('progress', progressKey(malId, episodeNumber))
  notifyProgress({ type: 'remove-episode', malId, episodeNumber })
}

export async function removeAnimeProgress(malId: number): Promise<void> {
  if (remoteStore) {
    await remoteStore.removeProgress([malId])
    const prefix = `${malId}:`
    for (const key of remoteProgress.keys()) {
      if (key.startsWith(prefix)) remoteProgress.delete(key)
    }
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

export async function clearAllProgress(): Promise<void> {
  if (remoteStore) {
    await remoteStore.clearProgress()
    remoteProgress.clear()
    notifyProgress({ type: 'clear' })
    return
  }
  await clearStoredProgress()
}
