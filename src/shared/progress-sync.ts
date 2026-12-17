import { clearProgress, readProgress, removeProgress, saveProgress } from '@/actions/progress'
import type { WatchProgress } from '@/shared/types/player'
import {
  applyRemoteProgress,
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

const pending = new Map<string, WatchProgress>()
const pendingRemovals = new Set<number>()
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
    } else if (!failed && (pending.size > 0 || pendingRemovals.size > 0 || pendingClear)) {
      scheduleFlush()
    }
  }
}

function onChange(change: ProgressChange): void {
  if (!userId) return
  if (change.type === 'upsert') {
    pendingRemovals.delete(change.item.malId)
    pending.set(progressKey(change.item.malId, change.item.episodeNumber), change.item)
  } else if (change.type === 'remove') {
    for (const [key, item] of pending) if (item.malId === change.malId) pending.delete(key)
    pendingRemovals.add(change.malId)
  } else {
    pending.clear()
    pendingRemovals.clear()
    pendingClear = true
  }
  scheduleFlush()
}

export async function pullProgress(options: PullOptions = {}): Promise<void> {
  if (!userId || !isBrowser()) return
  if (!options.force && isHidden()) return
  if (pullInFlight) return pullInFlight
  pullInFlight = (async () => {
    await flush()
    if (!userId) return
    if (!options.force && pullEtag && Date.now() - lastPullAt < PROGRESS_PULL_MIN_INTERVAL_MS) return
    const result = await readProgress(pullEtag)
    lastPullAt = Date.now()
    if (result.status === 'unchanged') return
    pullEtag = result.etag
    await applyRemoteProgress(result.data, new Set(pending.keys()))
  })()
    .catch(() => {})
    .finally(() => {
      pullInFlight = null
    })
  return pullInFlight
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
  pendingClear = false
  pullEtag = null
  lastPullAt = 0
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
  const firstLink = owner !== id
  if (owner && firstLink) await clearAllProgress()
  writeOwner(id)
  userId = id
  unsubscribe = subscribeProgressChanges(onChange)

  if (firstLink) {
    for (const item of await getAllProgress()) pending.set(progressKey(item.malId, item.episodeNumber), item)
  }
  await pullProgress({ force: true })
}
