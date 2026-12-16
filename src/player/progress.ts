import type { WatchProgress } from '@/shared/types/player'
import { getEpisodeStatus, getProgress, markWatched, progressKey, saveProgress } from '@/shared/storage'
import { hasFiniteDuration } from '@/player/media'
import { PROGRESS_SAVE_INTERVAL_MS, WATCH_MARK_SECONDS, WATCH_TICK_MS } from '@/player/constants'

export interface ProgressHost {
  readonly malId: number
  readonly episodeNumber: () => number
  readonly latestEpisode: () => number | undefined
  readonly video: () => HTMLVideoElement | null
  readonly duration: () => number
  readonly onMarked: () => void
}

export class ProgressTracker {
  resumeTime = 0
  watchedMarked = false

  private lastSavedTime = 0
  private playSeconds = 0
  private playTimer: ReturnType<typeof setInterval> | null = null
  private progressSaveTimer: ReturnType<typeof setInterval> | null = null

  constructor(private readonly host: ProgressHost) {}

  get key(): string {
    return progressKey(this.host.malId, this.host.episodeNumber())
  }

  private payload(): Omit<WatchProgress, 'updatedAt'> {
    const video = this.host.video()
    const fallbackDuration = this.host.duration() || 1
    return {
      currentTime: video ? video.currentTime : fallbackDuration,
      duration: video && hasFiniteDuration(video) ? video.duration : fallbackDuration,
      malId: this.host.malId,
      episodeNumber: this.host.episodeNumber(),
      latestEpisode: this.host.latestEpisode(),
    }
  }

  async save(): Promise<void> {
    const video = this.host.video()
    if (!video || !hasFiniteDuration(video)) return
    if (video.currentTime === this.lastSavedTime) return
    this.lastSavedTime = video.currentTime
    await saveProgress(this.key, {
      currentTime: video.currentTime,
      duration: video.duration,
      malId: this.host.malId,
      episodeNumber: this.host.episodeNumber(),
      latestEpisode: this.host.latestEpisode(),
    })
  }

  async savedResumeTime(): Promise<number> {
    const saved = await getProgress(this.key)
    if (!saved || (await getEpisodeStatus(this.key)) !== 'in_progress') return 0
    return saved.currentTime > 0 ? saved.currentTime : 0
  }

  async mark(): Promise<void> {
    if (this.watchedMarked) return
    this.watchedMarked = true
    await markWatched(this.key, this.payload())
    this.host.onMarked()
  }

  resetForEpisode(): void {
    this.resumeTime = 0
    this.lastSavedTime = 0
    this.watchedMarked = false
    this.resetPlaybackTracking()
  }

  consumeResumeTime(): number {
    const time = this.resumeTime
    this.resumeTime = 0
    return time
  }

  clearWatchedTimer(): void {
    if (this.playTimer) clearInterval(this.playTimer)
    this.playTimer = null
  }

  clearPlaybackTimers(): void {
    this.clearWatchedTimer()
    if (this.progressSaveTimer) clearInterval(this.progressSaveTimer)
    this.progressSaveTimer = null
  }

  resetPlaybackTracking(): void {
    this.clearPlaybackTimers()
    this.playSeconds = 0
  }

  startWatchedTimer(): void {
    if (this.watchedMarked || this.playTimer) return
    this.playTimer = setInterval(() => {
      this.playSeconds += 1
      if (this.playSeconds >= WATCH_MARK_SECONDS) void this.mark()
    }, WATCH_TICK_MS)
  }

  startPlaybackTimers(): void {
    this.startWatchedTimer()
    if (!this.progressSaveTimer) this.progressSaveTimer = setInterval(() => void this.save(), PROGRESS_SAVE_INTERVAL_MS)
  }
}
