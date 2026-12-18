import {
  clearProgress,
  readAnimeProgress,
  readProgress,
  removeEpisodeProgress,
  removeProgress,
  saveProgress,
} from '@/actions/progress'
import type { WatchProgress } from '@/shared/types/player'
import {
  applyRemoteAnimeProgress,
  applyRemoteLatestProgress,
  clearAllProgress,
  getAllProgress,
  progressKey,
  subscribeProgressChanges,
  type ProgressChange,
} from '@/shared/storage'
import {
  PROGRESS_FLUSH_DELAY_MS,
  PROGRESS_MAX_REMOVALS,
  PROGRESS_PULL_MIN_INTERVAL_MS,
  PROGRESS_RETRY_DELAY_MS,
} from '@/shared/progress'

const OWNER_KEY = 'nimeplay:progress-owner'

interface PullOptions {
  force?: boolean
}

let userId: string | null = null
let unsubscribe: (() => void) | null = null
let flushTimer: ReturnType<typeof setTimeout> | null = null
let flushing = false
let flushAgain = false
let pullInFlight: Promise<void> | null = null
let pullEtag: string | null = null
let lastPullAt = 0
const animePullInFlight = new Map<number, Promise<void>>()
const animePullEtags = new Map<number, string>()
const animeLastPullAt = new Map<number, number>()

const pending = new Map<string, WatchProgress>()
const pendingRemovals = new Set<number>()
const pendingEpisodeRemovals = new Map<string, { malId: number; episodeNumber: number }>()
let pendingClear = false

function isBrowser(): boolean {
  return typeof window !== 'undefined'
}

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden'
}

function readOwner(): string {
  try {
    return localStorage.getItem(OWNER_KEY) ?? ''
  } catch {
    return ''
  }
}

function writeOwner(id: string): void {
  try {
    localStorage.setItem(OWNER_KEY, id)
  } catch {}
}

export function clearProgressOwner(): void {
  try {
    localStorage.removeItem(OWNER_KEY)
  } catch {}
}

function scheduleFlush(delay = PROGRESS_FLUSH_DELAY_MS): void {
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(() => {
    flushTimer = null
    void flush()
  }, delay)
}

async function flush(): Promise<void> {
  if (!userId || !isBrowser()) return
  if (flushing) {
    flushAgain = true
    return
  }
  flushing = true
  let failed = false
  try {
    if (pendingClear) {
      await clearProgress()
      pendingClear = false
    }
    if (pendingRemovals.size > 0) {
      const malIds = [...pendingRemovals].slice(0, PROGRESS_MAX_REMOVALS)
      await removeProgress(malIds)
      for (const malId of malIds) pendingRemovals.delete(malId)
    }
    if (pendingEpisodeRemovals.size > 0) {
      const episodes = [...pendingEpisodeRemovals.values()].slice(0, PROGRESS_MAX_REMOVALS)
      await removeEpisodeProgress(episodes)
      for (const episode of episodes) {
        pendingEpisodeRemovals.delete(progressKey(episode.malId, episode.episodeNumber))
      }
    }
    if (pending.size > 0) {
      const items = [...pending.values()]
      await saveProgress(items)
      for (const item of items) pending.delete(progressKey(item.malId, item.episodeNumber))
    }
  } catch {
    failed = true
    scheduleFlush(PROGRESS_RETRY_DELAY_MS)
  } finally {
    flushing = false
    if (flushAgain) {
      flushAgain = false
      scheduleFlush(0)
    } else if (
      !failed &&
      (pending.size > 0 || pendingRemovals.size > 0 || pendingEpisodeRemovals.size > 0 || pendingClear)
    ) {
      scheduleFlush()
    }
  }
}

function onChange(change: ProgressChange): void {
  if (!userId) return
  if (change.type === 'upsert') {
    const key = progressKey(change.item.malId, change.item.episodeNumber)
    pendingRemovals.delete(change.item.malId)
    pendingEpisodeRemovals.delete(key)
    pending.set(key, change.item)
  } else if (change.type === 'remove') {
    for (const [key, item] of pending) if (item.malId === change.malId) pending.delete(key)
    for (const [key, episode] of pendingEpisodeRemovals) if (episode.malId === change.malId) pendingEpisodeRemovals.delete(key)
    pendingRemovals.add(change.malId)
  } else if (change.type === 'remove-episode') {
    const key = progressKey(change.malId, change.episodeNumber)
    pending.delete(key)
    if (!pendingRemovals.has(change.malId)) {
      pendingEpisodeRemovals.set(key, { malId: change.malId, episodeNumber: change.episodeNumber })
    }
  } else {
    pending.clear()
    pendingRemovals.clear()
    pendingEpisodeRemovals.clear()
    pendingClear = true
  }
  scheduleFlush()
}

export async function pullProgress(options: PullOptions = {}): Promise<void> {
  if (!userId || !isBrowser()) return
  if (!options.force && isHidden()) return
  if (pullInFlight) return pullInFlight
  const ownerId = userId
  const task = (async () => {
    await flush()
    if (userId !== ownerId) return
    if (!options.force && pullEtag && Date.now() - lastPullAt < PROGRESS_PULL_MIN_INTERVAL_MS) return
    const result = await readProgress(pullEtag)
    if (userId !== ownerId) return
    lastPullAt = Date.now()
    if (result.status === 'unchanged') {
      pullEtag = result.etag
      return
    }
    if (pendingClear) return
    const preserve = new Set(pending.keys())
    for (const key of pendingEpisodeRemovals.keys()) preserve.add(key)
    await applyRemoteLatestProgress(result.data, preserve, new Set(pendingRemovals))
    if (userId !== ownerId) return
    pullEtag = result.etag
  })()
    .catch(() => {})
    .finally(() => {
      if (pullInFlight === task) pullInFlight = null
    })
  pullInFlight = task
  return task
}

export async function pullAnimeProgress(malId: number, options: PullOptions = {}): Promise<void> {
  if (!userId || !isBrowser()) return
  if (!options.force && isHidden()) return
  const existing = animePullInFlight.get(malId)
  if (existing) return existing
  const ownerId = userId
  const task = (async () => {
    await flush()
    if (userId !== ownerId) return
    const etag = animePullEtags.get(malId) ?? null
    const last = animeLastPullAt.get(malId) ?? 0
    if (!options.force && etag && Date.now() - last < PROGRESS_PULL_MIN_INTERVAL_MS) return
    const result = await readAnimeProgress(malId, etag)
    if (userId !== ownerId) return
    animeLastPullAt.set(malId, Date.now())
    if (result.status === 'unchanged') {
      animePullEtags.set(malId, result.etag)
      return
    }
    if (pendingClear || pendingRemovals.has(malId)) return
    const prefix = `${malId}:`
    const preserve = new Set<string>()
    for (const key of pending.keys()) if (key.startsWith(prefix)) preserve.add(key)
    for (const key of pendingEpisodeRemovals.keys()) if (key.startsWith(prefix)) preserve.add(key)
    await applyRemoteAnimeProgress(malId, result.data, preserve)
    if (userId !== ownerId) return
    animePullEtags.set(malId, result.etag)
  })()
    .catch(() => {})
    .finally(() => {
      if (animePullInFlight.get(malId) === task) animePullInFlight.delete(malId)
    })
  animePullInFlight.set(malId, task)
  return task
}

function detach(): void {
  if (unsubscribe) {
    unsubscribe()
    unsubscribe = null
  }
  if (flushTimer) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
  pending.clear()
  pendingRemovals.clear()
  pendingEpisodeRemovals.clear()
  pendingClear = false
  pullInFlight = null
  pullEtag = null
  lastPullAt = 0
  animePullInFlight.clear()
  animePullEtags.clear()
  animeLastPullAt.clear()
}

export async function setProgressUser(id: string | null): Promise<void> {
  if (id === userId) return
  detach()
  userId = null
  if (!id || !isBrowser()) {
    userId = id
    return
  }

  const owner = readOwner()
  const sameOwner = !owner || owner === id
  if (owner && !sameOwner) await clearAllProgress()
  writeOwner(id)
  userId = id
  unsubscribe = subscribeProgressChanges(onChange)

  if (sameOwner) {
    for (const item of await getAllProgress()) pending.set(progressKey(item.malId, item.episodeNumber), item)
  }
  await pullProgress({ force: true })
}
