'use client'

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import type { ProgressSeed } from '@/shared/progress'
import type { WatchProgress } from '@/shared/types/player'
import {
  getContinueWatching,
  getEpisodeProgressMap,
  progressKey,
  subscribeProgressChanges,
  subscribeRemoteProgress,
  type ProgressChange,
} from '@/shared/progress-storage'
import { hasProgressUser, pullAnimeProgress, pullProgress } from '@/shared/progress-sync'

interface ProgressEntry {
  malId: number
  episodeNumber: number
  currentTime: number
  duration: number
  updatedAt: number
  latestEpisode?: number
}

const EMPTY: ReadonlyMap<number, ProgressEntry> = new Map()
const listeners = new Set<() => void>()
let entries = new Map<number, ProgressEntry>()
let snapshot: ReadonlyMap<number, ProgressEntry> = EMPTY
let ready = false

function emit(): void {
  snapshot = entries.size === 0 ? EMPTY : new Map(entries)
  for (const listener of listeners) listener()
}

function subscribeProgressMap(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getProgressMapSnapshot(): ReadonlyMap<number, ProgressEntry> {
  return snapshot
}

export function getProgressReadySnapshot(): boolean {
  return ready
}

function getProgressMapServerSnapshot(): ReadonlyMap<number, ProgressEntry> {
  return EMPTY
}

function getProgressReadyServerSnapshot(): boolean {
  return false
}

export function latestProgressMap(items: WatchProgress[]): Map<number, ProgressEntry> {
  const latest = new Map<number, ProgressEntry>()
  for (const item of items) {
    const current = latest.get(item.malId)
    if (
      !current ||
      item.episodeNumber > current.episodeNumber ||
      (item.episodeNumber === current.episodeNumber && item.updatedAt > current.updatedAt)
    ) {
      latest.set(item.malId, item)
    }
  }
  return latest
}

export interface ProgressSeedValue {
  seed: ProgressSeed | null
  episodeSeed: ProgressSeed | null
  latest: ReadonlyMap<number, ProgressEntry>
}

const EMPTY_SEED: ProgressSeedValue = { seed: null, episodeSeed: null, latest: EMPTY }

export const ProgressSeedContext = createContext<ProgressSeedValue>(EMPTY_SEED)

export function seedProgressMap(items: WatchProgress[]): boolean {
  if (ready) return false
  entries = latestProgressMap(items)
  ready = true
  emit()
  return true
}

export async function reloadProgressMap(): Promise<void> {
  try {
    const all = await getContinueWatching()
    entries = latestProgressMap(all)
  } catch {
    entries = new Map()
  }
  ready = true
  emit()
}

export async function syncProgressMap(
  fallback: ProgressEntry[] = [],
  options: { force?: boolean } = {},
): Promise<void> {
  const pulled = await pullProgress(options)
  const all = await getContinueWatching()
  if (pulled || !hasProgressUser()) entries = latestProgressMap(all.length > 0 ? all : fallback)
  else if (fallback.length > 0) entries = latestProgressMap(fallback)
  ready = true
  emit()
}

export function useProgressMap(): ReadonlyMap<number, ProgressEntry> {
  return useSyncExternalStore(subscribeProgressMap, getProgressMapSnapshot, getProgressMapServerSnapshot)
}

export function useProgressReady(): boolean {
  return useSyncExternalStore(subscribeProgressMap, getProgressReadySnapshot, getProgressReadyServerSnapshot)
}

export function useSeededProgress(): { progress: ReadonlyMap<number, ProgressEntry>; ready: boolean } {
  const stored = useProgressMap()
  const storedReady = useProgressReady()
  const seed = useContext(ProgressSeedContext)
  return {
    progress: storedReady ? stored : seed.latest,
    ready: storedReady || seed.seed !== null,
  }
}

function episodeProgressMap(malId: number, items: WatchProgress[] | null): Record<string, number> {
  const map: Record<string, number> = {}
  if (!items) return map
  for (const item of items) {
    if (item.malId !== malId || item.duration <= 0) continue
    map[progressKey(item.malId, item.episodeNumber)] = Math.min(item.currentTime / item.duration, 1)
  }
  return map
}

export function useEpisodeProgress(malId: number): Record<string, number> {
  const seed = useContext(ProgressSeedContext)
  const [episodeProgress, setEpisodeProgress] = useState(() =>
    episodeProgressMap(malId, seed.episodeSeed?.items ?? seed.seed?.items ?? null),
  )

  useEffect(() => {
    let cancelled = false
    const update = (allowEmpty = false) =>
      getEpisodeProgressMap(malId).then(progress => {
        if (cancelled) return
        setEpisodeProgress(previous =>
          allowEmpty || Object.keys(progress).length > 0 || Object.keys(previous).length === 0
            ? progress
            : previous,
        )
      })
    const refresh = () => {
      void pullAnimeProgress(malId)
        .then(() => update())
        .catch(() => {})
    }
    const onProgress = (change: ProgressChange) => {
      const allowEmpty =
        change.type === 'clear' ||
        ((change.type === 'remove' || change.type === 'remove-episode') && change.malId === malId)
      void update(allowEmpty)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    const unsubscribeLocal = subscribeProgressChanges(onProgress)
    const unsubscribeRemote = subscribeRemoteProgress(refresh)
    refresh()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      unsubscribeLocal()
      unsubscribeRemote()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [malId])

  return episodeProgress
}
