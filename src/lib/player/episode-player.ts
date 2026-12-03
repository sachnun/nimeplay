import type Hls from 'hls.js'
import type { PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from 'react'
import { fetchEpisodeInfo, fetchEpisodeStream } from '#lib/api'
import type { EpisodeInfo, EpisodeMeta, EpisodeStream, MirrorCandidate, SkipTime } from '#lib/types'
import { loadHls } from './hls'
import { bufferedEndAt, buildFallbackOrder, findDefaultMirror, hasFiniteDuration, listQualityLevels } from './media'
import { fetchSkipTimes } from '#lib/skip'
import {
  getAutoSkip,
  getEpisodeStatus,
  getProgress,
  markWatched,
  progressKey,
  saveProgress,
  setAutoSkip,
} from '#lib/storage'

export interface EpisodePlayerProps {
  malId: number
  episodeNumber: number
  episode: EpisodeMeta
  episodes: number[]
  animeTitle: string
  animeThumbnail: string
}

type SeekIndicator = { side: 'left' | 'right'; seconds: number } | null
type TapZone = 'left' | 'center' | 'right'
type Listener = () => void

export interface EpisodePlayerSnapshot {
  episode: EpisodeMeta
  currentEpisodeNum: number
  autoNextCountdown: number | null
  autoSkip: boolean
  bufferedPct: number
  controlsVisible: boolean
  currentTime: number
  duration: number
  isFullscreen: boolean
  isMuted: boolean
  isPlaying: boolean
  isSeeking: boolean
  loadingMessage: string
  nextEpisode: { num: number } | null
  prevEpisode: { num: number } | null
  progress: number
  resolving: boolean
  seekIndicator: SeekIndicator
  seekIndicatorKey: number
  showControls: boolean
  showEmpty: boolean
  showEpisodes: boolean
  showLoading: boolean
  showNative: boolean
  skipTimes: SkipTime[]
  speedBoost: boolean
  volume: number
  volumeIndicator: { volume: number; isMuted: boolean } | null
  wasLongPress: boolean
}

const CONTROLS_IDLE_MS = 3000
const MOBILE_CONTROLS_IDLE_MS = 5000
const START_CONTROLS_IDLE_MS = 1200
const CENTER_ICON_PX = 64
const CENTER_MARGIN_PX = 32
const CENTER_HIT_PX = CENTER_ICON_PX + CENTER_MARGIN_PX * 2
const CENTER_BAND_RATIO = 0.3
const RECOVERY_COOLDOWN_MS = 5000

function isInteractiveTarget(target: HTMLElement | null): boolean {
  if (!target) return false
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return true
  return Boolean(target.closest('a, button, [role="button"], [role="slider"]'))
}

function controlsIdleMs(): number {
  if (typeof window === 'undefined') return CONTROLS_IDLE_MS
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches ? MOBILE_CONTROLS_IDLE_MS : CONTROLS_IDLE_MS
}

function shouldSkipSegment(skipTime: SkipTime, time: number): boolean {
  return time >= skipTime.interval.startTime && time < skipTime.interval.endTime - 1
}

function attachNativeSource(video: HTMLVideoElement, url: string, onVideoError: () => void): void {
  video.src = url
  video.addEventListener('error', onVideoError, { once: true })
}

async function lockPlayerOrientation(orientation: 'landscape' | 'portrait'): Promise<void> {
  try {
    if (orientation === 'landscape')
      await (screen.orientation as unknown as { lock: (o: string) => Promise<void> }).lock('landscape')
    else (screen.orientation as unknown as { unlock: () => void }).unlock()
  } catch (error) {
    console.warn('screen.orientation lock/unlock failed', error)
  }
}

function setMediaPlaybackState(playing: boolean): void {
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator)
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
}

function setMediaHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null): void {
  try {
    navigator.mediaSession.setActionHandler(action, handler)
  } catch (error) {
    console.warn('mediaSession.setActionHandler failed', error)
  }
}

function getZone(clientX: number, el: HTMLElement): TapZone {
  const box = el.getBoundingClientRect()
  if (!box || box.width <= 0 || box.height <= 0) return 'center'
  const ratio = (clientX - box.left) / box.width
  if (ratio < CENTER_BAND_RATIO) return 'left'
  if (ratio < 1 - CENTER_BAND_RATIO) return 'center'
  return 'right'
}

function isInCenterHitbox(clientX: number, clientY: number, el: HTMLElement): boolean {
  const box = el.getBoundingClientRect()
  if (!box || box.width <= 0 || box.height <= 0) return false
  const dx = clientX - (box.left + box.width / 2)
  const dy = clientY - (box.top + box.height / 2)
  return Math.abs(dx) <= CENTER_HIT_PX / 2 && Math.abs(dy) <= CENTER_HIT_PX / 2
}

function clearAnyTimer(timer: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval> | null): void {
  if (timer) clearTimeout(timer)
}

export class EpisodePlayer {
  private readonly props: EpisodePlayerProps
  private readonly onNavigate: (url: string) => void
  private readonly onReplaceUrl: (url: string) => void

  private readonly listeners = new Set<Listener>()
  private snapshot: EpisodePlayerSnapshot

  episode: EpisodeMeta
  currentEpisodeNum: number
  directUrl: string | null = null
  directKind: 'hls' | 'file' | null = null
  resolvedStream: EpisodeStream | null = null
  resolving = true
  videoLoading = true
  loadingMessage = 'Menyiapkan player...'
  skipTimes: SkipTime[] = []
  autoSkip = false
  isPlaying = false
  autoNextCountdown: number | null = null
  showControls = true
  showEpisodes = false
  currentTime = 0
  duration = 0
  buffered = 0
  volume = 1
  isMuted = false
  isFullscreen = false
  isSeeking = false
  seekIndicator: SeekIndicator = null
  seekIndicatorKey = 0
  volumeIndicator: { volume: number; isMuted: boolean } | null = null
  speedBoost = false
  wasLongPress = false

  containerRef: HTMLDivElement | null = null
  videoRef: HTMLVideoElement | null = null

  private hls: Hls | null = null
  private resumeTime = 0
  private lastRecoveryAt = 0
  private autoPlayOnLoad = true
  private playbackSession = 0
  private fallbackFn: (() => void) | null = null
  private fallbackRunning = false
  private watchedMarked = false
  private lastSavedTime = 0
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private pendingStartHide = false
  private countdownTimer: ReturnType<typeof setInterval> | null = null
  private volumeIndicatorTimer: ReturnType<typeof setTimeout> | null = null
  private seekIndicatorTimer: ReturnType<typeof setTimeout> | null = null
  private playTimer: ReturnType<typeof setInterval> | null = null
  private progressSaveTimer: ReturnType<typeof setInterval> | null = null
  private playSeconds = 0
  private resetEpoch = 0
  private resetSettled: Promise<void> | null = null
  private videoCleanup: (() => void) | null = null
  private lastTap = { left: 0, center: 0, right: 0 }
  private pendingSingleTap: ReturnType<typeof setTimeout> | null = null
  private pendingWasVisible: boolean | null = null
  private seekAccumulator = 0
  private longPressTimer: ReturnType<typeof setTimeout> | null = null
  private longPressActive = false
  private previewSeekTimer: ReturnType<typeof setTimeout> | null = null
  private touchTracking = false
  private touchDownZone: TapZone = 'center'
  private touchInCenterHitbox = false
  private touchStartX = 0
  private touchStartY = 0
  private touchMoved = false
  private mouseDown = false
  private mouseDownZone: TapZone = 'center'
  private mouseDownInCenterHitbox = false
  private mouseDownX = 0
  private mouseDownY = 0
  private mousePointerId: number | null = null
  private skipFetched = false
  private mounted = false
  private attachedVideo: HTMLVideoElement | null = null
  private videoEventCleanup: (() => void) | null = null

  constructor(props: EpisodePlayerProps, onNavigate: (url: string) => void, onReplaceUrl: (url: string) => void) {
    this.props = props
    this.onNavigate = onNavigate
    this.onReplaceUrl = onReplaceUrl
    this.episode = { ...props.episode, sources: [...props.episode.sources] }
    this.currentEpisodeNum = props.episodeNumber
    this.snapshot = this.buildSnapshot()
  }

  private buildSnapshot(): EpisodePlayerSnapshot {
    return {
      episode: this.episode,
      currentEpisodeNum: this.currentEpisodeNum,
      autoNextCountdown: this.autoNextCountdown,
      autoSkip: this.autoSkip,
      bufferedPct: this.bufferedPct,
      controlsVisible: this.controlsVisible,
      currentTime: this.currentTime,
      duration: this.duration,
      isFullscreen: this.isFullscreen,
      isMuted: this.isMuted,
      isPlaying: this.isPlaying,
      isSeeking: this.isSeeking,
      loadingMessage: this.loadingMessage,
      nextEpisode: this.nextEpisode,
      prevEpisode: this.prevEpisode,
      progress: this.progress,
      resolving: this.resolving,
      seekIndicator: this.seekIndicator,
      seekIndicatorKey: this.seekIndicatorKey,
      showControls: this.showControls,
      showEmpty: this.showEmpty,
      showEpisodes: this.showEpisodes,
      showLoading: this.showLoading,
      showNative: this.showNative,
      skipTimes: this.skipTimes,
      speedBoost: this.speedBoost,
      volume: this.volume,
      volumeIndicator: this.volumeIndicator,
      wasLongPress: this.wasLongPress,
    }
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot()
    for (const listener of this.listeners) listener()
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): EpisodePlayerSnapshot => this.snapshot

  get progressStoreKey(): string {
    return progressKey(this.props.malId, this.currentEpisodeNum)
  }

  get qualityLevels(): MirrorCandidate[] {
    return listQualityLevels(this.episode.sources)
  }

  get showNative(): boolean {
    return Boolean(this.directUrl)
  }

  get showEmpty(): boolean {
    return !this.showNative && !this.resolving
  }

  get showLoading(): boolean {
    return this.resolving || (this.showNative && this.videoLoading)
  }

  get controlsVisible(): boolean {
    return !this.speedBoost && (this.showControls || !this.isPlaying)
  }

  get progress(): number {
    return this.duration > 0 ? (this.currentTime / this.duration) * 100 : 0
  }

  get bufferedPct(): number {
    return this.duration > 0 ? (this.buffered / this.duration) * 100 : 0
  }

  get nextEpisode(): { num: number } | null {
    return this.episodeAtOffset(1)
  }

  get prevEpisode(): { num: number } | null {
    return this.episodeAtOffset(-1)
  }

  private episodeAtOffset(offset: number): { num: number } | null {
    const list = this.props.episodes
    const idx = list.indexOf(this.currentEpisodeNum)
    const target = idx === -1 ? undefined : list[idx + offset]
    return target != null ? { num: target } : null
  }

  private latestAvailableEpisode(): number | undefined {
    const list = this.props.episodes
    return list.length ? Math.max(...list) : undefined
  }

  private currentProgressPayload() {
    const video = this.videoRef
    const fallbackDuration = this.duration || 1
    return {
      currentTime: video ? video.currentTime : fallbackDuration,
      duration: video && hasFiniteDuration(video) ? video.duration : fallbackDuration,
      malId: this.props.malId,
      episodeNumber: this.currentEpisodeNum,
      latestEpisode: this.latestAvailableEpisode(),
    }
  }

  private async doSaveProgress(): Promise<void> {
    const video = this.videoRef
    if (!video || !hasFiniteDuration(video)) return
    if (video.currentTime === this.lastSavedTime) return
    this.lastSavedTime = video.currentTime
    await saveProgress(this.progressStoreKey, {
      currentTime: video.currentTime,
      duration: video.duration,
      malId: this.props.malId,
      episodeNumber: this.currentEpisodeNum,
      latestEpisode: this.latestAvailableEpisode(),
    })
  }

  private async savedResumeTime(): Promise<number> {
    const saved = await getProgress(this.progressStoreKey)
    if (!saved || (await getEpisodeStatus(this.progressStoreKey)) !== 'in_progress') return 0
    return saved.currentTime > 0 ? saved.currentTime : 0
  }

  private async doMark(): Promise<void> {
    if (this.watchedMarked) return
    this.watchedMarked = true
    await markWatched(this.progressStoreKey, this.currentProgressPayload())
    clearAnyTimer(this.countdownTimer)
  }

  private autoSkipCurrentSegment(video: HTMLVideoElement): void {
    if (!this.autoSkip) return
    const current = this.skipTimes.find(skipTime => shouldSkipSegment(skipTime, video.currentTime))
    if (current) video.currentTime = current.interval.endTime
  }

  private async fetchSkipTimesIfNeeded(): Promise<void> {
    if (this.skipFetched) return
    const video = this.videoRef
    if (!video || !hasFiniteDuration(video)) return
    this.skipFetched = true
    const epNum = this.currentEpisodeNum
    if (!epNum || !video.duration) return
    this.skipTimes = await fetchSkipTimes(this.props.malId, epNum, video.duration)
    this.emit()
  }

  private resetSkip(): void {
    this.skipFetched = false
    this.skipTimes = []
  }

  private showVolumeIndicator(): void {
    const video = this.videoRef
    if (!video) return
    if (this.volumeIndicatorTimer) clearTimeout(this.volumeIndicatorTimer)
    this.volumeIndicator = { volume: video.volume, isMuted: video.muted }
    this.volumeIndicatorTimer = setTimeout(() => {
      this.volumeIndicator = null
      this.emit()
    }, 1000)
    this.emit()
  }

  private invalidatePlaybackSession(): void {
    this.playbackSession += 1
    this.fallbackFn = null
    this.fallbackRunning = false
  }

  private isCurrentSession(sessionId: number): boolean {
    return sessionId === this.playbackSession
  }

  private async prepareCandidate(candidate: MirrorCandidate): Promise<{ prepared: EpisodeStream | null } | null> {
    const cached = this.resolvedStream
    if (cached && cached.server === candidate.server && cached.quality === candidate.quality) {
      return { prepared: cached }
    }
    try {
      const stream = await fetchEpisodeStream(
        this.props.malId,
        this.currentEpisodeNum,
        candidate.server,
        candidate.quality,
      )
      if (stream) this.resolvedStream = stream
      return { prepared: stream }
    } catch {
      return null
    }
  }

  private async tryMirror(candidate: MirrorCandidate, sessionId: number): Promise<boolean> {
    if (!this.isCurrentSession(sessionId)) return false
    const result = await this.prepareCandidate(candidate)
    if (!result || !this.isCurrentSession(sessionId)) return false
    return this.activateDirectUrl(result.prepared?.playUrl, result.prepared?.kind ?? null)
  }

  private async resolveCandidateAt(candidates: MirrorCandidate[], index: number, sessionId: number) {
    if (!this.isCurrentSession(sessionId)) return { stop: true, nextIndex: index }
    this.loadingMessage = 'Mencoba sumber video lain...'
    this.emit()
    const next = candidates[index]
    if (!next) return { stop: true, nextIndex: index + 1 }
    const resolved = await this.tryMirror(next, sessionId)
    return { stop: !this.isCurrentSession(sessionId) || resolved, nextIndex: index + 1 }
  }

  private async resolveCandidateList(candidates: MirrorCandidate[], startIndex: number, sessionId: number) {
    for (let index = startIndex; index < candidates.length; index++) {
      const result = await this.resolveCandidateAt(candidates, index, sessionId)
      if (result.stop) return { nextIndex: result.nextIndex }
    }
    return { nextIndex: candidates.length }
  }

  private resetForFallbackAttempt(): void {
    this.loadingMessage = 'Mencoba sumber video lain...'
    this.resolving = true
    this.directUrl = null
    this.directKind = null
    this.emit()
  }

  private fallbackCandidates(startCandidate: MirrorCandidate): MirrorCandidate[] {
    return [startCandidate, ...buildFallbackOrder(this.episode.sources, startCandidate.quality, startCandidate)]
  }

  private startPlaybackResolution(): number {
    const sessionId = ++this.playbackSession
    this.fallbackRunning = false
    this.loadingMessage = 'Menyiapkan player...'
    this.resolving = true
    this.directUrl = null
    this.directKind = null
    this.emit()
    return sessionId
  }

  private async resolveInitialPlayback(
    startCandidate: MirrorCandidate,
    candidates: MirrorCandidate[],
    fallbackIdx: number,
    sessionId: number,
  ) {
    const initialResolved = await this.tryMirror(startCandidate, sessionId)
    if (!this.isCurrentSession(sessionId) || initialResolved) return { nextIndex: fallbackIdx }
    const result = await this.resolveCandidateList(candidates, fallbackIdx, sessionId)
    return { nextIndex: result.nextIndex }
  }

  private installFallbackHandler(
    candidates: MirrorCandidate[],
    sessionId: number,
    getFallbackIdx: () => number,
    setFallbackIdx: (index: number) => void,
  ): void {
    this.fallbackFn = () => {
      if (this.fallbackRunning || !this.isCurrentSession(sessionId)) return
      this.fallbackRunning = true
      void (async () => {
        try {
          this.resetForFallbackAttempt()
          const result = await this.resolveCandidateList(candidates, getFallbackIdx(), sessionId)
          setFallbackIdx(result.nextIndex)
          if (!this.isCurrentSession(sessionId)) return
          this.resolving = false
          this.emit()
        } finally {
          if (this.isCurrentSession(sessionId)) this.fallbackRunning = false
        }
      })()
    }
  }

  private canRecoverNow(): boolean {
    const now = Date.now()
    if (now - this.lastRecoveryAt < RECOVERY_COOLDOWN_MS) return false
    this.lastRecoveryAt = now
    return true
  }

  private triggerFallback(): void {
    const video = this.videoRef
    if (video && video.currentTime > 0) return
    this.fallbackFn?.()
  }

  private async playWithFallback(startCandidate: MirrorCandidate): Promise<void> {
    const sessionId = this.startPlaybackResolution()
    const candidates = this.fallbackCandidates(startCandidate)
    let fallbackIdx = 1
    this.installFallbackHandler(
      candidates,
      sessionId,
      () => fallbackIdx,
      index => {
        fallbackIdx = index
      },
    )
    const result = await this.resolveInitialPlayback(startCandidate, candidates, fallbackIdx, sessionId)
    fallbackIdx = result.nextIndex
    if (!this.isCurrentSession(sessionId)) return
    this.fallbackRunning = false
    this.resolving = false
    this.emit()
  }

  private destroyHls(): void {
    if (this.hls) {
      this.hls.destroy()
      this.hls = null
    }
  }

  private setHlsMaxBufferLength(length: number): void {
    if (this.hls) this.hls.config.maxBufferLength = length
  }

  private resumeAndAutoplay(video: HTMLVideoElement): void {
    if (this.resumeTime > 0) {
      video.currentTime = this.resumeTime
      this.resumeTime = 0
    }
    if (!this.autoPlayOnLoad) return
    this.autoPlayOnLoad = false
    if (video.paused) {
      void video.play().catch((error: unknown) => {
        if (video.paused && error instanceof DOMException && error.name === 'NotAllowedError') {
          this.isPlaying = false
          this.emit()
        }
      })
    }
  }

  private async attachHlsSource(video: HTMLVideoElement, url: string, handleError: () => void): Promise<void> {
    const HlsModule = (await loadHls()).default
    if (HlsModule.isSupported()) {
      const instance = new HlsModule({ maxBufferLength: 60, maxMaxBufferLength: 120 })
      this.hls = instance
      instance.loadSource(url)
      instance.attachMedia(video)
      instance.on(HlsModule.Events.ERROR, (_: unknown, data: { fatal?: boolean; type?: string }) => {
        if (!data.fatal) return
        if (data.type === 'mediaError' && this.canRecoverNow()) {
          instance.recoverMediaError()
          return
        }
        if (data.type === 'networkError' && this.videoRef && this.videoRef.currentTime > 0 && this.canRecoverNow()) {
          instance.startLoad()
          return
        }
        this.triggerFallback()
      })
      return
    }
    if (video.canPlayType('application/vnd.apple.mpegurl')) return attachNativeSource(video, url, handleError)
    this.triggerFallback()
  }

  private attachVideoSource(
    video: HTMLVideoElement,
    url: string,
    kind: 'hls' | 'file' | null,
    handleError: () => void,
  ): Promise<void> {
    if (kind === 'hls') return this.attachHlsSource(video, url, handleError)
    attachNativeSource(video, url, handleError)
    return Promise.resolve()
  }

  private onVideoError = (): void => {
    const mediaError = this.videoRef?.error
    if (this.hls && mediaError && mediaError.code === MediaError.MEDIA_ERR_DECODE) {
      if (this.canRecoverNow()) this.hls.recoverMediaError()
      return
    }
    this.triggerFallback()
  }

  private detachVideoSource(): void {
    this.videoCleanup?.()
    this.videoCleanup = null
    this.destroyHls()
  }

  private async applyVideoSource(): Promise<void> {
    const video = this.videoRef
    const url = this.directUrl
    if (!video) return
    if (!url) {
      this.destroyHls()
      try {
        video.pause()
        video.removeAttribute('src')
        video.load()
      } catch {}
      return
    }
    this.loadingMessage = 'Memuat video...'
    this.videoLoading = true
    this.emit()
    this.destroyHls()
    let stallTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      stallTimer = null
      const el = this.videoRef
      if (!el || !this.videoLoading) return
      if (el.readyState >= 2 || !el.paused) this.videoLoading = false
      else this.triggerFallback()
      this.emit()
    }, 15000)
    const clearStallTimer = () => {
      if (stallTimer) clearTimeout(stallTimer)
      stallTimer = null
    }
    const onFirstFrame = () => {
      this.videoLoading = false
      clearStallTimer()
      this.emit()
    }
    video.addEventListener('canplay', onFirstFrame, { once: true })
    video.addEventListener('loadeddata', onFirstFrame, { once: true })
    video.addEventListener('playing', onFirstFrame, { once: true })

    await this.attachVideoSource(video, url, this.directKind, this.onVideoError)

    if (video.readyState >= 2 || !video.paused) this.videoLoading = false
    if (!this.videoLoading) clearStallTimer()
    const onReady = () => this.resumeAndAutoplay(video)
    video.addEventListener('canplay', onReady)
    this.videoCleanup = () => {
      video.removeEventListener('canplay', onFirstFrame)
      video.removeEventListener('loadeddata', onFirstFrame)
      video.removeEventListener('playing', onFirstFrame)
      video.removeEventListener('canplay', onReady)
      video.removeEventListener('error', this.onVideoError)
      clearStallTimer()
      this.destroyHls()
    }
    this.emit()
  }

  private async exitPlayerFullscreen(): Promise<void> {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen()
      } catch (error) {
        console.warn('exitFullscreen failed', error)
      }
    }
    this.isFullscreen = false
    this.cancelAutoNext()
    await lockPlayerOrientation('portrait')
    this.emit()
  }

  toggleFullscreen = async (): Promise<void> => {
    const el = this.containerRef
    if (!el) return
    if (this.isFullscreen || document.fullscreenElement) {
      await this.exitPlayerFullscreen()
      return
    }
    try {
      await el.requestFullscreen()
    } catch (error) {
      console.warn('requestFullscreen failed', error)
    }
    await lockPlayerOrientation('landscape')
    if (document.fullscreenElement || this.isFullscreen) {
      this.isFullscreen = true
      this.resetIdle()
    }
    this.emit()
  }

  private handleKeyboardShortcut = (event: KeyboardEvent): boolean => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    const vol = this.videoRef?.volume ?? 1
    const shortcuts: Record<string, () => void> = {
      ' ': this.togglePlay,
      k: this.togglePlay,
      ArrowLeft: () => {
        this.seekRelative(-5)
        this.showSeekFeedback('left', 5)
      },
      ArrowRight: () => {
        this.seekRelative(5)
        this.showSeekFeedback('right', 5)
      },
      ArrowUp: () => this.changeVolume(vol + 0.1),
      ArrowDown: () => this.changeVolume(vol - 0.1),
      m: this.toggleMute,
      f: () => {
        void this.toggleFullscreen()
      },
    }
    const handler = shortcuts[key]
    if (!handler) return false
    event.preventDefault()
    handler()
    return true
  }

  private artwork(): MediaImage[] {
    const url = this.episode.thumbnail || this.props.animeThumbnail
    if (!url) return []
    let src = url
    try {
      src = new URL(url, window.location.href).href
    } catch {}
    return [96, 192, 256, 384, 512].map(size => ({ src, sizes: `${size}x${size}`, type: 'image/jpeg' }))
  }

  private updateMediaMetadata(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: this.episode.title,
      artist: `Episode ${this.currentEpisodeNum}`,
      album: this.props.animeTitle,
      artwork: this.artwork(),
    })
  }

  private installMediaHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    setMediaHandler('play', () => {
      if (this.videoRef) void this.videoRef.play()
    })
    setMediaHandler('pause', () => this.videoRef?.pause())
    setMediaHandler('seekbackward', details => this.seekRelative(-(details.seekOffset ?? 10)))
    setMediaHandler('seekforward', details => this.seekRelative(details.seekOffset ?? 10))
    setMediaHandler('previoustrack', () => {
      if (this.prevEpisode) this.navigateEpisode(this.prevEpisode.num)
    })
    setMediaHandler('nexttrack', () => {
      if (this.nextEpisode) this.navigateEpisode(this.nextEpisode.num)
    })
  }

  private clearWatchedTimer(): void {
    if (this.playTimer) clearInterval(this.playTimer)
    this.playTimer = null
  }

  private clearPlaybackTimers(): void {
    this.clearWatchedTimer()
    if (this.progressSaveTimer) clearInterval(this.progressSaveTimer)
    this.progressSaveTimer = null
  }

  private resetPlaybackTracking(): void {
    this.clearPlaybackTimers()
    this.playSeconds = 0
  }

  private startWatchedTimer(): void {
    if (this.watchedMarked || this.playTimer) return
    this.playTimer = setInterval(() => {
      this.playSeconds += 1
      if (this.playSeconds >= 10) void this.doMark()
    }, 1000)
  }

  private onPlay = (): void => {
    this.isPlaying = true
    this.onPlaybackStarted()
    this.startWatchedTimer()
    if (!this.progressSaveTimer) this.progressSaveTimer = setInterval(() => void this.doSaveProgress(), 5000)
    this.updatePlayingState(true)
    this.emit()
  }

  private onPause = (): void => {
    this.isPlaying = false
    this.videoLoading = false
    void this.doSaveProgress()
    this.clearPlaybackTimers()
    this.updatePlayingState(false)
    this.emit()
  }

  private onPlaying = (): void => {
    this.videoLoading = false
    this.emit()
  }

  private onEnded = (): void => {
    this.isPlaying = false
    void this.doSaveProgress()
    void this.doMark()
    void this.saveNextEpisodeResume()
    this.clearPlaybackTimers()
    if (this.isFullscreen && this.nextEpisode) this.startAutoNextCountdown()
    this.emit()
  }

  private updateBuffered(video: HTMLVideoElement): void {
    if (video.buffered.length > 0) this.buffered = bufferedEndAt(video)
  }

  private onTimeUpdate(video: HTMLVideoElement): void {
    if (!this.isSeeking) this.currentTime = video.currentTime
    this.updateBuffered(video)
    if (this.skipTimes.length > 0) this.autoSkipCurrentSegment(video)
    this.emit()
  }

  private onDurationChange(video: HTMLVideoElement): void {
    if (video.duration && Number.isFinite(video.duration)) this.duration = video.duration
    void this.fetchSkipTimesIfNeeded()
    this.emit()
  }

  private onVolumeChange(video: HTMLVideoElement): void {
    this.volume = video.volume
    this.isMuted = video.muted
    this.emit()
  }

  private registerVideoEvents(video: HTMLVideoElement): () => void {
    const handleTimeUpdate = () => this.onTimeUpdate(video)
    const handleDurationChange = () => this.onDurationChange(video)
    const handleProgress = () => {
      this.updateBuffered(video)
      this.emit()
    }
    const handleVolumeChange = () => this.onVolumeChange(video)
    video.addEventListener('play', this.onPlay)
    video.addEventListener('pause', this.onPause)
    video.addEventListener('playing', this.onPlaying)
    video.addEventListener('ended', this.onEnded)
    video.addEventListener('timeupdate', handleTimeUpdate)
    video.addEventListener('durationchange', handleDurationChange)
    video.addEventListener('progress', handleProgress)
    video.addEventListener('volumechange', handleVolumeChange)
    return () => {
      video.removeEventListener('play', this.onPlay)
      video.removeEventListener('pause', this.onPause)
      video.removeEventListener('playing', this.onPlaying)
      video.removeEventListener('ended', this.onEnded)
      video.removeEventListener('timeupdate', handleTimeUpdate)
      video.removeEventListener('durationchange', handleDurationChange)
      video.removeEventListener('progress', handleProgress)
      video.removeEventListener('volumechange', handleVolumeChange)
    }
  }

  private clearPendingTap(): void {
    if (this.pendingSingleTap) clearTimeout(this.pendingSingleTap)
    this.pendingSingleTap = null
    this.pendingWasVisible = null
  }

  private resetFeedback(): void {
    if (this.seekIndicatorTimer) clearTimeout(this.seekIndicatorTimer)
    this.seekIndicatorTimer = null
    this.seekAccumulator = 0
    this.seekIndicator = null
  }

  private scheduleSingleToggle(): void {
    this.clearPendingTap()
    this.pendingWasVisible = this.showControls
    this.pendingSingleTap = setTimeout(() => {
      const wasVisible = this.pendingWasVisible
      this.pendingSingleTap = null
      this.pendingWasVisible = null
      if (wasVisible !== null && this.showControls !== wasVisible) return
      this.toggleControlsVisibility()
    }, 300)
  }

  private schedulePlayPause(): void {
    this.clearPendingTap()
    this.pendingSingleTap = setTimeout(() => {
      this.pendingSingleTap = null
      this.pendingWasVisible = null
      if (!this.controlsVisible) return
      this.togglePlay()
    }, 300)
  }

  private handleZoneTap(zone: TapZone, withinCenterHitbox = false): void {
    const now = Date.now()
    const isDoubleTap = now - this.lastTap[zone] < 300
    this.lastTap[zone] = now
    if (zone === 'center') {
      if (isDoubleTap) {
        this.clearPendingTap()
        void this.toggleFullscreen()
        return
      }
      if (withinCenterHitbox && this.controlsVisible) this.schedulePlayPause()
      else this.scheduleSingleToggle()
      return
    }
    if (!isDoubleTap) return this.scheduleSingleToggle()
    this.clearPendingTap()
    const delta = zone === 'left' ? -10 : 10
    this.seekRelative(delta)
    this.showSeekFeedback(zone, Math.abs(delta))
  }

  private speedCanStart(): boolean {
    const video = this.videoRef
    return Boolean(video && !video.paused)
  }

  private speedStart = (): void => {
    this.clearPendingTap()
    this.longPressActive = true
    this.wasLongPress = true
    const video = this.videoRef
    if (!video) return
    this.setHlsMaxBufferLength(120)
    video.playbackRate = 3
    this.showControls = false
    this.showEpisodes = false
    this.clearIdleTimer()
    this.speedBoost = true
    this.emit()
  }

  private speedStop(): void {
    this.longPressActive = false
    const video = this.videoRef
    if (video) video.playbackRate = 1
    this.setHlsMaxBufferLength(60)
    this.speedBoost = false
    this.emit()
  }

  private speedCancelTimer(): void {
    if (this.longPressTimer) clearTimeout(this.longPressTimer)
    this.longPressTimer = null
  }

  private speedStartTimer(): void {
    this.speedCancelTimer()
    this.longPressTimer = setTimeout(this.speedStart, 400)
  }

  private speedActive(): boolean {
    return this.longPressActive
  }

  private speedClear(): void {
    this.longPressActive = false
    if (this.speedBoost) this.speedStop()
    else this.speedBoost = false
    this.wasLongPress = false
  }

  private cancelPreview(): void {
    if (this.previewSeekTimer) clearTimeout(this.previewSeekTimer)
    this.previewSeekTimer = null
  }

  private schedulePreview(): void {
    this.cancelPreview()
    this.previewSeekTimer = setTimeout(() => {
      this.previewSeekTimer = null
      if (!this.isSeeking) return
      const video = this.videoRef
      if (!video) return
      const target = this.currentTime
      if (!Number.isFinite(target)) return
      if (Math.abs(video.currentTime - target) < 0.25) return
      try {
        video.currentTime = target
      } catch (error) {
        console.warn('preview seek failed', error)
      }
    }, 350)
  }

  private clampSeekTime(time: number): number | null {
    if (!Number.isFinite(time)) return null
    return Math.max(0, Math.min(time, this.duration || 0))
  }

  onSeekStart = (): void => {
    this.cancelPreview()
    this.isSeeking = true
    this.showControls = true
    this.clearIdleTimer()
    this.emit()
  }

  onSeekPreview = (time: number): void => {
    const clamped = this.clampSeekTime(time)
    if (clamped === null) return
    this.currentTime = clamped
    this.schedulePreview()
    this.emit()
  }

  onSeekCommit = (time: number): void => {
    this.cancelPreview()
    const clamped = this.clampSeekTime(time)
    if (clamped === null) return
    this.seekTo(clamped)
    this.isSeeking = false
    this.resetIdle()
    this.emit()
  }

  handleVideoTouchStart = (event: ReactTouchEvent<HTMLElement>): void => {
    if (event.touches.length !== 1) {
      this.touchTracking = false
      this.speedCancelTimer()
      return
    }
    const touch = event.touches[0]
    if (!touch) return
    const el = event.currentTarget as HTMLElement | null
    this.touchDownZone = el ? getZone(touch.clientX, el) : 'center'
    this.touchInCenterHitbox = el ? isInCenterHitbox(touch.clientX, touch.clientY, el) : false
    this.touchStartX = touch.clientX
    this.touchStartY = touch.clientY
    this.touchMoved = false
    this.touchTracking = true
    if (this.touchDownZone === 'right' && this.speedCanStart()) this.speedStartTimer()
  }

  handleVideoTouchMove = (event: ReactTouchEvent<HTMLElement>): void => {
    if (!this.touchTracking || event.touches.length !== 1) return
    const touch = event.touches[0]
    if (!touch) return
    if (Math.hypot(touch.clientX - this.touchStartX, touch.clientY - this.touchStartY) > 12) {
      this.speedCancelTimer()
      this.touchMoved = true
    }
  }

  handleVideoTouchEnd = (event: ReactTouchEvent<HTMLElement>): void => {
    if (!this.touchTracking) return
    this.touchTracking = false
    if (this.speedActive()) {
      if (event.cancelable) event.preventDefault()
      this.speedCancelTimer()
      this.speedStop()
      setTimeout(() => {
        this.wasLongPress = false
      }, 50)
      return
    }
    this.speedCancelTimer()
    if (this.touchMoved) return
    if (event.cancelable) event.preventDefault()
    this.handleZoneTap(this.touchDownZone, this.touchInCenterHitbox)
  }

  handleVideoTouchCancel = (): void => {
    this.touchTracking = false
    this.speedCancelTimer()
    if (this.speedActive()) this.speedStop()
  }

  handleVideoPointerDown = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.pointerType === 'touch' || event.button !== 0) return
    const el = event.currentTarget as HTMLElement | null
    this.mouseDownZone = el ? getZone(event.clientX, el) : 'center'
    this.mouseDownInCenterHitbox = el ? isInCenterHitbox(event.clientX, event.clientY, el) : false
    this.mouseDownX = event.clientX
    this.mouseDownY = event.clientY
    this.mouseDown = true
    this.mousePointerId = event.pointerId
    if (el) {
      try {
        el.setPointerCapture(event.pointerId)
      } catch (error) {
        console.warn('setPointerCapture failed', error)
      }
    }
    if (this.mouseDownZone === 'right' && this.speedCanStart()) this.speedStartTimer()
  }

  handleVideoPointerMove = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.pointerType === 'touch' || !this.mouseDown) return
    if (this.mousePointerId !== null && event.pointerId !== this.mousePointerId) return
    if (Math.hypot(event.clientX - this.mouseDownX, event.clientY - this.mouseDownY) > 8) this.speedCancelTimer()
  }

  handleVideoPointerUp = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.pointerType === 'touch' || !this.mouseDown) return
    if (this.mousePointerId !== null && event.pointerId !== this.mousePointerId) return
    this.mouseDown = false
    this.mousePointerId = null
    if (this.speedActive()) {
      this.speedCancelTimer()
      this.speedStop()
      setTimeout(() => {
        this.wasLongPress = false
      }, 50)
      return
    }
    this.speedCancelTimer()
    if (Math.hypot(event.clientX - this.mouseDownX, event.clientY - this.mouseDownY) > 10) return
    event.preventDefault()
    this.handleZoneTap(this.mouseDownZone, this.mouseDownInCenterHitbox)
  }

  handleVideoPointerCancel = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.pointerType === 'touch') return
    this.mouseDown = false
    this.mousePointerId = null
    this.speedCancelTimer()
    if (this.speedActive()) this.speedStop()
  }

  private clearGestureState(): void {
    this.speedCancelTimer()
    this.cancelPreview()
    this.resetFeedback()
    this.clearPendingTap()
    this.touchTracking = false
    this.touchMoved = false
    this.mouseDown = false
    this.mousePointerId = null
    this.speedClear()
    this.isSeeking = false
    this.wasLongPress = false
  }

  private async resetForEpisode(): Promise<void> {
    const epoch = ++this.resetEpoch
    clearAnyTimer(this.countdownTimer)
    this.resetPlaybackTracking()
    this.countdownTimer = null
    this.lastSavedTime = 0
    this.resumeTime = 0
    this.autoNextCountdown = null
    this.currentTime = 0
    this.duration = 0
    this.buffered = 0
    this.isPlaying = this.autoPlayOnLoad
    this.isSeeking = false
    this.seekIndicator = null
    this.resolving = true
    this.loadingMessage = 'Menyiapkan player...'
    this.pendingStartHide = true
    this.resetSkip()
    this.clearGestureState()
    this.emit()

    const pendingReset = (async () => {
      try {
        const resume = await this.savedResumeTime()
        if (epoch !== this.resetEpoch) return
        this.resumeTime = resume
        this.watchedMarked = (await getEpisodeStatus(this.progressStoreKey)) === 'completed'
      } catch {}
    })()
    this.resetSettled = pendingReset
    await pendingReset
    if (this.resetSettled === pendingReset) this.resetSettled = null
  }

  private async saveNextEpisodeResume(): Promise<void> {
    const next = this.nextEpisode
    if (!next) return
    await saveProgress(progressKey(this.props.malId, next.num), {
      currentTime: 0,
      duration: 1,
      malId: this.props.malId,
      episodeNumber: next.num,
      latestEpisode: this.latestAvailableEpisode(),
    })
  }

  private loadEpisodeSource(): void {
    if (typeof window === 'undefined') return
    const def = findDefaultMirror(this.episode) ?? this.qualityLevels[0]
    if (!def) {
      this.resolving = false
      this.emit()
      return
    }
    const gate = this.resetSettled
    if (!gate) {
      void this.playWithFallback(def)
      return
    }
    void gate
      .catch(() => {})
      .then(() => {
        void this.playWithFallback(def)
      })
  }

  private async loadEpisodeInPlace(epNum: number, shouldAutoPlay = false): Promise<void> {
    this.invalidatePlaybackSession()
    this.resetEpoch++
    this.resolving = true
    this.loadingMessage = 'Menyiapkan episode...'
    this.directUrl = null
    this.directKind = null
    this.autoPlayOnLoad = shouldAutoPlay
    this.resumeTime = 0
    this.resolvedStream = null
    this.detachVideoSource()
    const video = this.videoRef
    if (video) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    this.emit()
    let data: EpisodeInfo | null = null
    try {
      data = await fetchEpisodeInfo(this.props.malId, epNum)
    } catch {
      this.resolving = false
      this.emit()
      return
    }
    if (!data) {
      this.resolving = false
      this.emit()
      return
    }
    this.episode = { title: data.episode.title, thumbnail: data.episode.thumbnail, sources: data.episode.sources }
    this.currentEpisodeNum = data.episodeNumber
    this.onReplaceUrl(`/anime/${this.props.malId}/${data.episodeNumber}`)
    document.title = `${data.episode.title} - Nimeplay`
    this.emit()
    this.loadEpisodeSource()
  }

  navigateEpisode = (epNum: number): void => {
    if (this.isFullscreen) void this.loadEpisodeInPlace(epNum, Boolean(this.videoRef && !this.videoRef.paused))
    else this.onNavigate(`/anime/${this.props.malId}/${epNum}`)
  }

  cancelAutoNext = (): void => {
    if (this.countdownTimer) clearInterval(this.countdownTimer)
    this.countdownTimer = null
    this.autoNextCountdown = null
  }

  goNextNow = (): void => {
    this.cancelAutoNext()
    if (!this.nextEpisode) return
    if (this.isFullscreen) void this.loadEpisodeInPlace(this.nextEpisode.num, true)
    else this.onNavigate(`/anime/${this.props.malId}/${this.nextEpisode.num}`)
    this.emit()
  }

  private startAutoNextCountdown(): void {
    this.autoNextCountdown = 5
    this.countdownTimer = setInterval(() => {
      if (this.autoNextCountdown === null) return
      if (!this.isFullscreen) return this.cancelAutoNext()
      if (this.autoNextCountdown <= 1) this.goNextNow()
      else this.autoNextCountdown -= 1
      this.emit()
    }, 1000)
    this.emit()
  }

  private showPausedControls(): void {
    this.showControls = true
    this.clearIdleTimer()
  }

  private onPlaybackStarted(): void {
    this.videoLoading = false
    if (this.pendingStartHide) {
      this.pendingStartHide = false
      this.resetIdle(START_CONTROLS_IDLE_MS)
    } else this.resetIdle()
  }

  private updatePlayingState(playing: boolean): void {
    if (playing) this.onPlaybackStarted()
    else this.showPausedControls()
    setMediaPlaybackState(playing)
  }

  toggleAutoSkip = (): void => {
    this.autoSkip = !this.autoSkip
    void setAutoSkip(this.autoSkip)
    this.emit()
  }

  private onFullscreenChange = (): void => {
    this.isFullscreen = Boolean(document.fullscreenElement)
    if (this.isFullscreen) this.resetIdle()
    if (!this.isFullscreen) {
      this.cancelAutoNext()
      void lockPlayerOrientation('portrait')
    }
    this.emit()
  }

  private onKey = (event: KeyboardEvent): void => {
    if (!this.showNative) return
    const target = event.target instanceof HTMLElement ? event.target : null
    if (isInteractiveTarget(target)) return
    this.handleKeyboardShortcut(event)
  }

  private onPointerActivity = (): void => {
    this.resetIdle()
  }

  private onLeave = (): void => {
    if (this.isSeeking) return
    if (this.videoRef && !this.videoRef.paused) {
      this.showControls = false
      this.showEpisodes = false
      this.emit()
    }
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = null
  }

  private hideControlsNow(): void {
    this.showControls = false
    this.showEpisodes = false
    this.clearIdleTimer()
    this.emit()
  }

  private shouldHideControlsOnIdle(): boolean {
    return !this.isSeeking && !this.showEpisodes && Boolean(this.videoRef && !this.videoRef.paused)
  }

  private hideControlsIfIdle(): void {
    if (this.shouldHideControlsOnIdle()) this.hideControlsNow()
  }

  private resetIdle(ms = controlsIdleMs()): void {
    if (this.speedBoost) return this.hideControlsNow()
    this.showControls = true
    this.clearIdleTimer()
    this.idleTimer = setTimeout(() => this.hideControlsIfIdle(), ms)
    this.emit()
  }

  private toggleControlsVisibility(): void {
    if (this.speedBoost || this.showControls) return this.hideControlsNow()
    this.resetIdle()
  }

  toggleEpisodesPanel = (): void => {
    this.showEpisodes = !this.showEpisodes
    if (this.showEpisodes && this.idleTimer) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    } else this.resetIdle()
    this.emit()
  }

  toggleMute = (): void => {
    if (this.videoRef) this.videoRef.muted = !this.videoRef.muted
    this.showVolumeIndicator()
  }

  changeVolume = (value: number): void => {
    const clamped = Math.max(0, Math.min(1, value))
    this.volume = clamped
    if (clamped > 0) this.isMuted = false
    const video = this.videoRef
    if (!video) return
    video.volume = clamped
    if (video.muted && clamped > 0) video.muted = false
    this.showVolumeIndicator()
    this.emit()
  }

  togglePlay = (): void => {
    const video = this.videoRef
    const playing = video ? !video.paused : this.isPlaying
    if (playing) {
      this.isPlaying = false
      this.autoPlayOnLoad = false
      this.videoLoading = false
      video?.pause()
      this.emit()
      return
    }
    this.isPlaying = true
    this.autoPlayOnLoad = true
    if (video && video.readyState >= 2) {
      void video.play().catch(() => {
        this.isPlaying = false
        this.emit()
      })
    } else {
      this.videoLoading = true
    }
    this.emit()
  }

  private seekTo(time: number): void {
    const video = this.videoRef
    if (!video) return
    video.currentTime = Math.max(0, Math.min(time, video.duration || 0))
  }

  private seekRelative(delta: number): void {
    const video = this.videoRef
    if (!video) return
    const newTime = Math.max(0, Math.min(video.currentTime + delta, video.duration || 0))
    this.currentTime = newTime
    video.currentTime = newTime
    this.emit()
  }

  private showSeekFeedback(side: 'left' | 'right', seconds: number): void {
    if (this.seekIndicatorTimer) clearTimeout(this.seekIndicatorTimer)
    this.seekAccumulator += seconds
    this.seekIndicator = { side, seconds: this.seekAccumulator }
    this.seekIndicatorKey++
    this.seekIndicatorTimer = setTimeout(() => {
      this.seekIndicator = null
      this.seekAccumulator = 0
      this.emit()
    }, 800)
    this.emit()
  }

  private activateDirectUrl(url: string | null | undefined, kind: 'hls' | 'file' | null): boolean {
    if (!url) return false
    this.directUrl = url
    this.directKind = kind
    this.emit()
    void this.applyVideoSource()
    return true
  }

  setContainer = (el: HTMLDivElement | null): void => {
    const previous = this.containerRef
    if (previous) {
      previous.removeEventListener('mousemove', this.onPointerActivity)
      previous.removeEventListener('mouseleave', this.onLeave)
    }
    this.containerRef = el
    if (el) {
      el.addEventListener('mousemove', this.onPointerActivity)
      el.addEventListener('mouseleave', this.onLeave)
    }
  }

  setVideo = (el: HTMLVideoElement | null): void => {
    if (!el && this.attachedVideo) {
      this.videoEventCleanup?.()
      this.videoEventCleanup = null
      this.attachedVideo = null
    }
    this.videoRef = el
    if (el) this.attachedVideo = el
    if (el || this.directUrl) void this.applyVideoSource()
  }

  mount = (): void => {
    if (this.mounted) return
    this.mounted = true
    document.body.style.overflow = ''
    void getAutoSkip().then(value => {
      this.autoSkip = value
      this.emit()
    })
    const video = this.videoRef
    if (video) this.videoEventCleanup = this.registerVideoEvents(video)
    document.addEventListener('fullscreenchange', this.onFullscreenChange)
    window.addEventListener('keydown', this.onKey)
    this.installMediaHandlers()
    this.updateMediaMetadata()
    void this.resetForEpisode().then(() => {
      if (this.episode.sources.length > 0) this.loadEpisodeSource()
      else void this.hydrateEpisodeSources()
    })
  }

  private async hydrateEpisodeSources(): Promise<void> {
    let data: EpisodeInfo | null = null
    try {
      data = await fetchEpisodeInfo(this.props.malId, this.currentEpisodeNum)
    } catch {
      this.resolving = false
      this.emit()
      return
    }
    if (!data) {
      this.resolving = false
      this.emit()
      return
    }
    this.episode = { title: data.episode.title, thumbnail: data.episode.thumbnail, sources: data.episode.sources }
    this.emit()
    this.loadEpisodeSource()
  }

  unmount = (): void => {
    if (!this.mounted) return
    this.mounted = false
    void this.doSaveProgress()
    this.videoEventCleanup?.()
    this.videoEventCleanup = null
    const current = this.attachedVideo ?? this.videoRef
    if (current) {
      try {
        current.pause()
      } catch {}
      current.removeAttribute('src')
      try {
        current.load()
      } catch {}
    }
    this.detachVideoSource()
    this.invalidatePlaybackSession()
    clearAnyTimer(this.countdownTimer)
    clearAnyTimer(this.idleTimer)
    if (this.volumeIndicatorTimer) clearTimeout(this.volumeIndicatorTimer)
    clearAnyTimer(this.seekIndicatorTimer)
    this.clearPlaybackTimers()
    this.clearGestureState()
    document.removeEventListener('fullscreenchange', this.onFullscreenChange)
    window.removeEventListener('keydown', this.onKey)
    const container = this.containerRef
    if (container) {
      container.removeEventListener('mousemove', this.onPointerActivity)
      container.removeEventListener('mouseleave', this.onLeave)
    }
    this.containerRef = null
    this.attachedVideo = null
    if (this.isFullscreen || document.fullscreenElement) void this.exitPlayerFullscreen()
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) navigator.mediaSession.metadata = null
  }
}
