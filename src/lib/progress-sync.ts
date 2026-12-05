import type { WatchProgress } from '#lib/types'
import {
  applyRemoteProgress,
  clearAllProgress,
  getAllProgress,
  progressKey,
  subscribeProgressChanges,
  type ProgressChange,
} from '#lib/storage'

const API = '/api/v1/progress'
const OWNER_KEY = 'nimeplay:progress-owner'
const FLUSH_DELAY_MS = 800
const RETRY_DELAY_MS = 15_000

interface ProgressResponse {
  data?: WatchProgress[]
}

let userId: string | null = null
let unsubscribe: (() => void) | null = null
let flushTimer: ReturnType<typeof setTimeout> | null = null
let flushing = false
let flushAgain = false
let pullInFlight: Promise<void> | null = null

const pending = new Map<string, WatchProgress>()
const pendingRemovals = new Set<number>()
let pendingClear = false

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof fetch !== 'undefined'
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

function scheduleFlush(delay = FLUSH_DELAY_MS): void {
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(() => {
    flushTimer = null
    void flush()
  }, delay)
}

async function send(method: 'PUT' | 'DELETE' | 'GET', query = '', body?: unknown): Promise<Response> {
  const url = `${API}${query}`
  if (method === 'GET') return fetch(url, { method, credentials: 'same-origin' })
  const init: RequestInit = { method, credentials: 'same-origin' }
  if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' }
    init.body = JSON.stringify(body)
  }
  return fetch(url, init)
}

async function flush(): Promise<void> {
  if (!userId || !isBrowser()) return
  if (flushing) {
    flushAgain = true
    return
  }
  flushing = true
  try {
    if (pendingClear) {
      const response = await send('DELETE', '?all=1')
      if (!response.ok) throw new Error(`Clear failed: ${response.status}`)
      pendingClear = false
    }
    for (const malId of pendingRemovals) {
      const response = await send('DELETE', `?malId=${malId}`)
      if (!response.ok) throw new Error(`Remove failed: ${response.status}`)
      pendingRemovals.delete(malId)
    }
    if (pending.size > 0) {
      const items = [...pending.values()]
      const response = await send('PUT', '', { items })
      if (!response.ok) throw new Error(`Save failed: ${response.status}`)
      for (const item of items) pending.delete(progressKey(item.malId, item.episodeNumber))
    }
  } catch {
    scheduleFlush(RETRY_DELAY_MS)
  } finally {
    flushing = false
    if (flushAgain) {
      flushAgain = false
      scheduleFlush(0)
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

export async function pullProgress(): Promise<void> {
  if (!userId || !isBrowser()) return
  if (pullInFlight) return pullInFlight
  pullInFlight = (async () => {
    await flush()
    if (!userId) return
    const response = await send('GET')
    if (!response.ok) return
    const body = (await response.json()) as ProgressResponse
    if (!Array.isArray(body.data)) return
    await applyRemoteProgress(body.data, new Set(pending.keys()))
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
  await pullProgress()
}
