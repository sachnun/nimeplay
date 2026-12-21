import type { WatchProgress } from '@/shared/types/player'
import { notifyRemoteProgress } from './events'
import { progressKey } from './progress-status'

export interface ProgressRemoteStore {
  saveProgress: (items: WatchProgress[]) => Promise<void>
  removeProgress: (malIds: number[]) => Promise<void>
  removeEpisodeProgress: (episodes: { malId: number; episodeNumber: number }[]) => Promise<void>
  clearProgress: () => Promise<void>
}

let remoteStore: ProgressRemoteStore | null = null
let remoteProgress = new Map<string, WatchProgress>()

export function setProgressMode(store: ProgressRemoteStore | null): void {
  remoteStore = store
  remoteProgress = new Map()
}

export function activeRemoteStore(): ProgressRemoteStore | null {
  return remoteStore
}

export function isRemote(): boolean {
  return remoteStore !== null
}

export function getRemoteProgressItem(key: string): WatchProgress | null {
  return remoteProgress.get(key) ?? null
}

export function listRemoteProgress(): WatchProgress[] {
  return [...remoteProgress.values()]
}

export function setRemoteProgressItem(key: string, item: WatchProgress): void {
  remoteProgress.set(key, item)
}

export function deleteRemoteProgressItem(key: string): void {
  remoteProgress.delete(key)
}

export function deleteRemoteProgressAnime(malId: number): void {
  const prefix = `${malId}:`
  for (const key of remoteProgress.keys()) {
    if (key.startsWith(prefix)) remoteProgress.delete(key)
  }
}

export function clearRemoteProgress(): void {
  remoteProgress.clear()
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
  deleteRemoteProgressAnime(malId)
  for (const item of items) {
    if (item.malId === malId) remoteProgress.set(progressKey(item.malId, item.episodeNumber), item)
  }
  notifyRemoteProgress()
}
