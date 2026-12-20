'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  getContinueWatching,
  getEpisodeProgressMap,
  subscribeProgressChanges,
  subscribeRemoteProgress,
} from '@/shared/storage'
import { pullAnimeProgress, pullProgress } from '@/shared/progress-sync'

interface ProgressEntry {
  malId: number
  episodeNumber: number
  currentTime: number
  duration: number
  updatedAt: number
  latestEpisode?: number
}

const EMPTY: ReadonlyMap<number, ProgressEntry> = new Map()
const HAS_PROGRESS_KEY = 'nimeplay:has-progress'
const listeners = new Set<() => void>()
let entries = new Map<number, ProgressEntry>()
let snapshot: ReadonlyMap<number, ProgressEntry> = EMPTY
let ready = false

function persistHasProgress(hasProgress: boolean): void {
  if (typeof window === 'undefined') return
  try {
    const value = hasProgress ? '1' : '0'
    if (localStorage.getItem(HAS_PROGRESS_KEY) !== value) localStorage.setItem(HAS_PROGRESS_KEY, value)
  } catch {}
}

function emit(): void {
  snapshot = entries.size === 0 ? EMPTY : new Map(entries)
  persistHasProgress(entries.size > 0)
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

export async function reloadProgressMap(): Promise<void> {
  try {
    const all = await getContinueWatching()
    entries = new Map(all.map(item => [item.malId, item]))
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
  try {
    await pullProgress(options)
    const all = await getContinueWatching()
    const next = all.length > 0 ? all : fallback
    entries = new Map(next.map(item => [item.malId, item]))
  } catch {
    entries = new Map(fallback.map(item => [item.malId, item]))
  }
  ready = true
  emit()
}

export function useProgressMap(): ReadonlyMap<number, ProgressEntry> {
  return useSyncExternalStore(subscribeProgressMap, getProgressMapSnapshot, getProgressMapServerSnapshot)
}

export function useProgressReady(): boolean {
  return useSyncExternalStore(subscribeProgressMap, getProgressReadySnapshot, getProgressReadyServerSnapshot)
}

export function useEpisodeProgress(malId: number): Record<string, number> {
  const [episodeProgress, setEpisodeProgress] = useState<Record<string, number>>({})

  useEffect(() => {
    let cancelled = false
    const update = () =>
      getEpisodeProgressMap(malId).then(progress => {
        if (!cancelled) setEpisodeProgress(progress)
      })
    const refresh = () => {
      void update()
      void pullAnimeProgress(malId)
        .then(update)
        .catch(() => {})
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    const unsubscribeLocal = subscribeProgressChanges(() => void update())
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
