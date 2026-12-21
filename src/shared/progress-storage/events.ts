import type { WatchProgress } from '@/shared/types/player'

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

export function notifyProgress(change: ProgressChange): void {
  for (const listener of progressListeners) listener(change)
}

export function notifyRemoteProgress(): void {
  for (const listener of remoteProgressListeners) listener()
}
