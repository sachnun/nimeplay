import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { WatchProgress, WatchProgressStatus } from '@/shared/types/player'
import type { ProgressHost } from '@/player/progress'

interface SavedPayload {
  key: string
  data: Omit<WatchProgress, 'updatedAt'>
}

const state = vi.hoisted(() => ({
  progress: null as WatchProgress | null,
  status: 'in_progress' as WatchProgressStatus,
  saved: [] as SavedPayload[],
  marked: [] as SavedPayload[],
}))

vi.mock('@/shared/progress-storage', () => ({
  getProgress: async () => state.progress,
  getEpisodeStatus: async () => state.status,
  markWatched: async (key: string, data: Omit<WatchProgress, 'updatedAt'>) => {
    state.marked.push({ key, data })
  },
  saveProgress: async (key: string, data: Omit<WatchProgress, 'updatedAt'>) => {
    state.saved.push({ key, data })
  },
  progressKey: (malId: number, episodeNumber: number) => `${malId}:${episodeNumber}`,
}))

const { ProgressTracker } = await import('@/player/progress')

function video(currentTime: number, duration = 100): HTMLVideoElement {
  return { currentTime, duration } as unknown as HTMLVideoElement
}

function host(overrides: Partial<ProgressHost> = {}): ProgressHost & { marked: number } {
  const target = {
    malId: 1,
    episodeNumber: () => 2,
    latestEpisode: () => 12,
    video: () => video(30),
    duration: () => 100,
    onMarked: () => {
      target.marked += 1
    },
    marked: 0,
    ...overrides,
  }
  return target
}

beforeEach(() => {
  state.progress = null
  state.status = 'in_progress'
  state.saved = []
  state.marked = []
  vi.useRealTimers()
})

describe('ProgressTracker', () => {
  it('builds the store key from mal id and episode', () => {
    expect(new ProgressTracker(host()).key).toBe('1:2')
  })

  it('saves the current video position once per position', async () => {
    const tracker = new ProgressTracker(host())
    await tracker.save()
    await tracker.save()

    expect(state.saved).toHaveLength(1)
    expect(state.saved[0]).toEqual({
      key: '1:2',
      data: { currentTime: 30, duration: 100, malId: 1, episodeNumber: 2, latestEpisode: 12 },
    })
  })

  it('skips saving without a video or finite duration', async () => {
    const missing = new ProgressTracker(host({ video: () => null }))
    const notFinite = new ProgressTracker(host({ video: () => video(30, Number.POSITIVE_INFINITY) }))
    await missing.save()
    await notFinite.save()
    expect(state.saved).toHaveLength(0)
  })

  it('restores a resume time only for in progress episodes', async () => {
    state.progress = { currentTime: 42, duration: 100, updatedAt: 0, malId: 1, episodeNumber: 2 }
    const tracker = new ProgressTracker(host())
    expect(await tracker.savedResumeTime()).toBe(42)

    state.status = 'completed'
    expect(await tracker.savedResumeTime()).toBe(0)

    state.progress = null
    expect(await tracker.savedResumeTime()).toBe(0)
  })

  it('consumes the resume time once', () => {
    const tracker = new ProgressTracker(host())
    tracker.resumeTime = 15
    expect(tracker.consumeResumeTime()).toBe(15)
    expect(tracker.consumeResumeTime()).toBe(0)
  })

  it('marks the episode watched only once and notifies the host', async () => {
    const target = host()
    const tracker = new ProgressTracker(target)
    await Promise.all([tracker.mark(), tracker.mark()])

    expect(tracker.watchedMarked).toBe(true)
    expect(state.marked).toHaveLength(1)
    expect(target.marked).toBe(1)
  })

  it('saves periodically without marking a partially watched episode as completed', async () => {
    vi.useFakeTimers()
    const target = host()
    const tracker = new ProgressTracker(target)
    tracker.startPlaybackTimers()

    vi.advanceTimersByTime(15_000)
    await Promise.resolve()
    await Promise.resolve()
    expect(state.saved.length).toBeGreaterThanOrEqual(1)
    expect(state.saved[0]?.data.currentTime).toBe(30)
    expect(state.saved[0]?.data.duration).toBe(100)
    expect(tracker.watchedMarked).toBe(false)
    expect(target.marked).toBe(0)
    expect(state.marked).toHaveLength(0)
  })

  it('stops the timers on clear and reset', async () => {
    vi.useFakeTimers()
    const target = host()
    const tracker = new ProgressTracker(target)
    tracker.startPlaybackTimers()
    tracker.clearPlaybackTimers()

    vi.advanceTimersByTime(60_000)
    await Promise.resolve()
    expect(tracker.watchedMarked).toBe(false)
    expect(state.saved).toHaveLength(0)
  })

  it('resets resume and watched state for a new episode', async () => {
    const tracker = new ProgressTracker(host())
    tracker.resumeTime = 20
    tracker.watchedMarked = true
    tracker.resetForEpisode()

    expect(tracker.resumeTime).toBe(0)
    expect(tracker.watchedMarked).toBe(false)
  })
})
