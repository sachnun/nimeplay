import {
  clearProgress,
  readAnimeProgress,
  readProgress,
  removeEpisodeProgress,
  removeProgress,
  saveProgress,
} from '@/actions/progress'
import {
  applyRemoteAnimeProgress,
  applyRemoteLatestProgress,
  clearLocalProgress,
  getAllProgress,
  setProgressMode,
  type ProgressRemoteStore,
} from '@/shared/progress-storage'
import { PROGRESS_MAX_ITEMS, PROGRESS_PULL_MIN_INTERVAL_MS, type ProgressSeed } from '@/shared/progress'
import { chunkValues } from '@/shared/utils/chunk'

const remoteStore: ProgressRemoteStore = {
  saveProgress,
  removeProgress,
  removeEpisodeProgress,
  clearProgress,
}

interface PullOptions {
  force?: boolean
}

let userId: string | null = null
let pullInFlight: Promise<boolean> | null = null
let pullEtag: string | null = null
let lastPullAt = 0
const animePullInFlight = new Map<number, Promise<void>>()
const animePullEtags = new Map<number, string>()
const animeLastPullAt = new Map<number, number>()
let pendingSeed: ProgressSeed | null = null
const pendingAnimeSeeds = new Map<number, ProgressSeed>()

function isBrowser(): boolean {
  return typeof window !== 'undefined'
}

function isHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden'
}

export function primeProgress(seed: ProgressSeed): void {
  if (seed.malId === undefined) pendingSeed = seed
  else pendingAnimeSeeds.set(seed.malId, seed)
}

function consumeSeed(): boolean {
  const seed = pendingSeed
  if (!seed || !userId || seed.userId !== userId) return false
  pendingSeed = null
  pullEtag = seed.etag
  lastPullAt = Date.now()
  applyRemoteLatestProgress(seed.items)
  return true
}

function consumeAnimeSeed(malId: number): boolean {
  const seed = pendingAnimeSeeds.get(malId)
  if (!seed || !userId || seed.userId !== userId) return false
  pendingAnimeSeeds.delete(malId)
  animePullEtags.set(malId, seed.etag)
  animeLastPullAt.set(malId, Date.now())
  applyRemoteAnimeProgress(malId, seed.items)
  return true
}

export function hasProgressUser(): boolean {
  return userId !== null
}

export async function pullProgress(options: PullOptions = {}): Promise<boolean> {
  if (!userId || !isBrowser()) return false
  if (consumeSeed()) return true
  if (!options.force && isHidden()) return true
  if (pullInFlight) return pullInFlight
  const ownerId = userId
  const task = (async (): Promise<boolean> => {
    if (userId !== ownerId) return false
    if (!options.force && pullEtag && Date.now() - lastPullAt < PROGRESS_PULL_MIN_INTERVAL_MS) return true
    const result = await readProgress(pullEtag)
    if (userId !== ownerId) return false
    lastPullAt = Date.now()
    if (result.status === 'unchanged') {
      pullEtag = result.etag
      return true
    }
    applyRemoteLatestProgress(result.data)
    if (userId !== ownerId) return false
    pullEtag = result.etag
    return true
  })()
    .catch(() => false)
    .finally(() => {
      if (pullInFlight === task) pullInFlight = null
    })
  pullInFlight = task
  return task
}

export async function pullAnimeProgress(malId: number, options: PullOptions = {}): Promise<void> {
  if (!userId || !isBrowser()) return
  if (consumeAnimeSeed(malId)) return
  if (!options.force && isHidden()) return
  const existing = animePullInFlight.get(malId)
  if (existing) return existing
  const ownerId = userId
  const task = (async () => {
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
    applyRemoteAnimeProgress(malId, result.data)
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
  pullInFlight = null
  pullEtag = null
  lastPullAt = 0
  animePullInFlight.clear()
  animePullEtags.clear()
  animeLastPullAt.clear()
}

export async function setProgressUser(id: string | null): Promise<void> {
  if (id === userId) return
  const previousUser = userId
  detach()
  userId = null
  if (pendingSeed && pendingSeed.userId !== id) pendingSeed = null
  for (const [malId, seed] of pendingAnimeSeeds) if (seed.userId !== id) pendingAnimeSeeds.delete(malId)
  if (!id || !isBrowser()) {
    setProgressMode(null)
    userId = id
    return
  }

  const local = previousUser === null ? await getAllProgress() : []
  if (local.length > 0) {
    pendingSeed = null
    for (const [malId, seed] of pendingAnimeSeeds) if (seed.userId === id) pendingAnimeSeeds.delete(malId)
  }

  let synced = true
  if (local.length > 0) {
    try {
      for (const items of chunkValues(local, PROGRESS_MAX_ITEMS)) await remoteStore.saveProgress(items)
    } catch {
      synced = false
    }
  }

  if (synced) await clearLocalProgress()
  setProgressMode(remoteStore)
  userId = id
  await pullProgress({ force: true })
}
