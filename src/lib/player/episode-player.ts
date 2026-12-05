import type { PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from 'react'
import { fetchEpisodeInfo, fetchEpisodeStream } from '#lib/api'
import type { EpisodeInfo, EpisodeMeta, EpisodeStream, MirrorCandidate, SkipTime } from '#lib/types'
import {
  RECOVERY_COOLDOWN_MS,
  attachNativeSource,
  lockPlayerOrientation,
  shouldSkipSegment,
  type SeekIndicator,
} from './dom'
import { bufferedEndAt, buildFallbackOrder, findDefaultMirror, hasFiniteDuration, listQualityLevels } from './media'
import { ControlsVisibility } from './controls'
import { GestureController } from './gestures'
import { createPlayerKeyHandler } from './keys'
import { HlsAttachment } from './hls-player'
import { AutoNextCountdown } from './countdown'
import { ProgressTracker } from './progress'
import { registerVideoEvents } from './video-events'
import { mediaArtwork, setMediaHandler, setMediaPlaybackState, updateMediaMetadata } from './session'
import { fetchSkipTimes } from '#lib/skip'
import { getAutoSkip, getEpisodeStatus, progressKey, saveProgress, setAutoSkip } from '#lib/storage'

export interface EpisodePlayerProps {
  malId: number
  episodeNumber: number
  episode: EpisodeMeta
  episodes: number[]
  animeTitle: string
  animeThumbnail: string
}

const RESOLUTION_ROUNDS = 2
const RESOLUTION_RETRIES = 1
const RESOLUTION_RETRY_DELAY_MS = 1500
const INFO_ATTEMPTS = 2
const INFO_RETRY_DELAY_MS = 1200

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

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

export class EpisodePlayer {
  private readonly props: EpisodePlayerProps
  private readonly onNavigate: (url: string) => void
  private readonly onReplaceUrl: (url: string) => void

  private readonly listeners = new Set<Listener>()
  private readonly progressTracker: ProgressTracker
  private readonly countdown: AutoNextCountdown
  private readonly controls: ControlsVisibility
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
  currentTime = 0
  duration = 0
  buffered = 0
  isFullscreen = false

  containerRef: HTMLDivElement | null = null
  videoRef: HTMLVideoElement | null = null

  private readonly hlsAttachment: HlsAttachment
  private readonly gestures: GestureController
  private readonly keys: (event: KeyboardEvent) => void
  private lastRecoveryAt = 0
  private autoPlayOnLoad = true
  private playbackSession = 0
  private resolutionRetries = RESOLUTION_RETRIES
  private fallbackFn: (() => void) | null = null
  private fallbackRunning = false
  private resetEpoch = 0
  private resetSettled: Promise<void> | null = null
  private videoCleanup: (() => void) | null = null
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
    this.hlsAttachment = new HlsAttachment({
      canRecoverNow: () => this.canRecoverNow(),
      triggerFallback: () => this.triggerFallback(),
    })
    this.controls = new ControlsVisibility({
      isPlaying: () => this.isPlaying,
      isSeeking: () => this.gestures.isSeeking,
      speedBoost: () => this.gestures.speedBoost,
      videoPaused: () => (this.videoRef ? this.videoRef.paused : null),
      emit: () => this.emit(),
    })
    this.gestures = new GestureController({
      video: () => this.videoRef,
      duration: () => this.duration,
      currentTime: () => this.currentTime,
      setCurrentTime: value => {
        this.currentTime = value
      },
      emit: () => this.emit(),
      controls: this.controls,
      setMaxBufferLength: length => this.hlsAttachment.setMaxBufferLength(length),
      togglePlay: () => this.togglePlay(),
      seekTo: time => this.seekTo(time),
      seekRelative: delta => this.seekRelative(delta),
      toggleFullscreen: () => this.toggleFullscreen(),
      exitFullscreen: () => this.exitPlayerFullscreen(),
      isFullscreen: () => this.isFullscreen || Boolean(document.fullscreenElement),
    })
    this.keys = createPlayerKeyHandler({
      togglePlay: () => this.togglePlay(),
      seekBackward: () => {
        this.seekRelative(-5)
        this.gestures.showSeekFeedback('left', 5)
      },
      seekForward: () => {
        this.seekRelative(5)
        this.gestures.showSeekFeedback('right', 5)
      },
      volumeUp: () => this.gestures.changeVolume((this.videoRef?.volume ?? 1) + 0.1),
      volumeDown: () => this.gestures.changeVolume((this.videoRef?.volume ?? 1) - 0.1),
      toggleMute: () => this.gestures.toggleMute(),
      toggleFullscreen: () => {
        void this.toggleFullscreen()
      },
    })
    this.progressTracker = new ProgressTracker({
      malId: props.malId,
      episodeNumber: () => this.currentEpisodeNum,
      latestEpisode: () => this.latestAvailableEpisode(),
      video: () => this.videoRef,
      duration: () => this.duration,
      onMarked: () => this.countdown.cancel(),
    })
    this.countdown = new AutoNextCountdown({
      isFullscreen: () => this.isFullscreen,
      hasNext: () => Boolean(this.nextEpisode),
      goNext: () => this.goNextNow(),
      emit: () => this.emit(),
    })
    this.snapshot = this.buildSnapshot()
  }

  private buildSnapshot(): EpisodePlayerSnapshot {
    return {
      episode: this.episode,
      currentEpisodeNum: this.currentEpisodeNum,
      autoNextCountdown: this.countdown.countdown,
      autoSkip: this.autoSkip,
      bufferedPct: this.bufferedPct,
      controlsVisible: this.controls.visible,
      currentTime: this.currentTime,
      duration: this.duration,
      isFullscreen: this.isFullscreen,
      isMuted: this.gestures.isMuted,
      isPlaying: this.isPlaying,
      isSeeking: this.gestures.isSeeking,
      loadingMessage: this.loadingMessage,
      nextEpisode: this.nextEpisode,
      prevEpisode: this.prevEpisode,
      progress: this.progress,
      resolving: this.resolving,
      seekIndicator: this.gestures.seekIndicator,
      seekIndicatorKey: this.gestures.seekIndicatorKey,
      showControls: this.controls.showControls,
      showEmpty: this.showEmpty,
      showEpisodes: this.controls.showEpisodes,
      showLoading: this.showLoading,
      showNative: this.showNative,
      skipTimes: this.skipTimes,
      speedBoost: this.gestures.speedBoost,
      volume: this.gestures.volume,
      volumeIndicator: this.gestures.volumeIndicator,
      wasLongPress: this.gestures.wasLongPress,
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
    this.resolutionRetries = RESOLUTION_RETRIES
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

          if (!this.showNative && this.resolutionRetries > 0) {
            this.resolutionRetries -= 1
            this.loadingMessage = 'Menyiapkan ulang...'
            this.emit()
            await delay(RESOLUTION_RETRY_DELAY_MS)
            if (!this.isCurrentSession(sessionId)) return
            setFallbackIdx(0)
            this.fallbackRunning = false
            this.fallbackFn?.()
            return
          }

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

    for (let round = 0; round < RESOLUTION_ROUNDS; round++) {
      if (round > 0) {
        this.loadingMessage = 'Menyiapkan ulang...'
        this.resolving = true
        this.emit()
        await delay(RESOLUTION_RETRY_DELAY_MS)
        if (!this.isCurrentSession(sessionId)) return
        fallbackIdx = 1
      }

      const result = await this.resolveInitialPlayback(startCandidate, candidates, 1, sessionId)
      fallbackIdx = result.nextIndex
      if (!this.isCurrentSession(sessionId)) return
      if (this.showNative) break
    }

    this.fallbackRunning = false
    this.resolving = false
    this.emit()
  }

  private resumeAndAutoplay(video: HTMLVideoElement): void {
    const resumeTime = this.progressTracker.consumeResumeTime()
    if (resumeTime > 0) video.currentTime = resumeTime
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

  private attachVideoSource(
    video: HTMLVideoElement,
    url: string,
    kind: 'hls' | 'file' | null,
    handleError: () => void,
  ): Promise<void> {
    if (kind === 'hls') return this.hlsAttachment.attach(video, url, handleError)
    attachNativeSource(video, url, handleError)
    return Promise.resolve()
  }

  private onVideoError = (): void => {
    this.hlsAttachment.handleVideoError(this.videoRef?.error ?? null)
  }

  private detachVideoSource(): void {
    this.videoCleanup?.()
    this.videoCleanup = null
    this.hlsAttachment.destroy()
  }

  private async applyVideoSource(): Promise<void> {
    const video = this.videoRef
    const url = this.directUrl
    if (!video) return
    if (!url) {
      this.hlsAttachment.destroy()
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
    this.hlsAttachment.destroy()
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
      this.hlsAttachment.destroy()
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
    this.countdown.cancel()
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
      this.controls.resetIdle()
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
        this.gestures.showSeekFeedback('left', 5)
      },
      ArrowRight: () => {
        this.seekRelative(5)
        this.gestures.showSeekFeedback('right', 5)
      },
      ArrowUp: () => this.gestures.changeVolume(vol + 0.1),
      ArrowDown: () => this.gestures.changeVolume(vol - 0.1),
      m: this.gestures.toggleMute,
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
    return mediaArtwork(this.episode.thumbnail, this.props.animeThumbnail)
  }

  private updateMediaMetadata(): void {
    updateMediaMetadata({
      title: this.episode.title,
      episodeNumber: this.currentEpisodeNum,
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

  private onPlay = (): void => {
    this.isPlaying = true
    this.onPlaybackStarted()
    this.progressTracker.startPlaybackTimers()
    this.updatePlayingState(true)
    this.emit()
  }

  private onPause = (): void => {
    this.isPlaying = false
    this.videoLoading = false
    void this.progressTracker.save()
    this.progressTracker.clearPlaybackTimers()
    this.updatePlayingState(false)
    this.emit()
  }

  private onPlaying = (): void => {
    this.videoLoading = false
    this.emit()
  }

  private onEnded = (): void => {
    this.isPlaying = false
    void this.progressTracker.save()
    void this.progressTracker.mark()
    void this.saveNextEpisodeResume()
    this.progressTracker.clearPlaybackTimers()
    if (this.isFullscreen && this.nextEpisode) this.countdown.start()
    this.emit()
  }

  private updateBuffered(video: HTMLVideoElement): void {
    if (video.buffered.length > 0) this.buffered = bufferedEndAt(video)
  }

  private onTimeUpdate(video: HTMLVideoElement): void {
    if (!this.gestures.isSeeking) this.currentTime = video.currentTime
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
    this.gestures.syncVolume(video)
  }

  private registerVideoEvents(video: HTMLVideoElement): () => void {
    return registerVideoEvents(video, {
      onPlay: this.onPlay,
      onPause: this.onPause,
      onPlaying: this.onPlaying,
      onEnded: this.onEnded,
      onTimeUpdate: el => this.onTimeUpdate(el),
      onDurationChange: el => this.onDurationChange(el),
      onProgress: el => {
        this.updateBuffered(el)
        this.emit()
      },
      onVolumeChange: el => this.onVolumeChange(el),
    })
  }

  private async resetForEpisode(): Promise<void> {
    const epoch = ++this.resetEpoch
    this.countdown.cancel()
    this.progressTracker.resetForEpisode()
    this.currentTime = 0
    this.duration = 0
    this.buffered = 0
    this.isPlaying = this.autoPlayOnLoad
    this.gestures.isSeeking = false
    this.gestures.seekIndicator = null
    this.resolving = true
    this.loadingMessage = 'Menyiapkan player...'
    this.controls.prepareStartHide()
    this.resetSkip()
    this.gestures.clear()
    this.emit()

    const pendingReset = (async () => {
      try {
        const resume = await this.progressTracker.savedResumeTime()
        if (epoch !== this.resetEpoch) return
        this.progressTracker.resumeTime = resume
        this.progressTracker.watchedMarked = (await getEpisodeStatus(this.progressTracker.key)) === 'completed'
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

  retry = (): void => {
    if (this.resolving) return
    if (this.episode.sources.length === 0) {
      this.resolving = true
      this.loadingMessage = 'Menyiapkan player...'
      this.emit()
      void this.hydrateEpisodeSources()
      return
    }
    const def = findDefaultMirror(this.episode) ?? this.qualityLevels[0]
    if (!def) return
    void this.playWithFallback(def)
  }

  private async loadEpisodeInPlace(epNum: number, shouldAutoPlay = false): Promise<void> {
    this.invalidatePlaybackSession()
    this.resetEpoch++
    this.resolving = true
    this.loadingMessage = 'Menyiapkan episode...'
    this.directUrl = null
    this.directKind = null
    this.autoPlayOnLoad = shouldAutoPlay
    this.progressTracker.resumeTime = 0
    this.resolvedStream = null
    this.detachVideoSource()
    const video = this.videoRef
    if (video) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    this.emit()
    const data = await this.fetchInfo(epNum)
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
    this.countdown.cancel()
  }

  goNextNow = (): void => {
    this.countdown.cancel()
    if (!this.nextEpisode) return
    if (this.isFullscreen) void this.loadEpisodeInPlace(this.nextEpisode.num, true)
    else this.onNavigate(`/anime/${this.props.malId}/${this.nextEpisode.num}`)
    this.emit()
  }

  private onPlaybackStarted(): void {
    this.videoLoading = false
    this.controls.onPlaybackStarted()
  }

  private updatePlayingState(playing: boolean): void {
    if (playing) this.onPlaybackStarted()
    else this.controls.showPaused()
    setMediaPlaybackState(playing)
  }

  toggleAutoSkip = (): void => {
    this.autoSkip = !this.autoSkip
    void setAutoSkip(this.autoSkip)
    this.emit()
  }

  private onFullscreenChange = (): void => {
    this.isFullscreen = Boolean(document.fullscreenElement)
    if (this.isFullscreen) this.controls.resetIdle()
    if (!this.isFullscreen) {
      this.countdown.cancel()
      void lockPlayerOrientation('portrait')
    }
    this.emit()
  }

  private onKey = (event: KeyboardEvent): void => {
    if (this.showNative) this.keys(event)
  }

  private onPointerActivity = (): void => {
    this.controls.resetIdle()
  }

  private onLeave = (): void => {
    if (this.gestures.isSeeking) return
    if (this.videoRef && !this.videoRef.paused) {
      this.controls.hideNow()
      this.emit()
    }
  }

  toggleEpisodesPanel = (): void => {
    this.controls.toggleEpisodes()
  }

  handleVideoTouchStart = (event: ReactTouchEvent<HTMLElement>): void => {
    this.gestures.handleVideoTouchStart(event)
  }

  handleVideoTouchMove = (event: ReactTouchEvent<HTMLElement>): void => {
    this.gestures.handleVideoTouchMove(event)
  }

  handleVideoTouchEnd = (event: ReactTouchEvent<HTMLElement>): void => {
    this.gestures.handleVideoTouchEnd(event)
  }

  handleVideoTouchCancel = (): void => {
    this.gestures.handleVideoTouchCancel()
  }

  handleVideoPointerDown = (event: ReactPointerEvent<HTMLElement>): void => {
    this.gestures.handleVideoPointerDown(event)
  }

  handleVideoPointerMove = (event: ReactPointerEvent<HTMLElement>): void => {
    this.gestures.handleVideoPointerMove(event)
  }

  handleVideoPointerUp = (event: ReactPointerEvent<HTMLElement>): void => {
    this.gestures.handleVideoPointerUp(event)
  }

  handleVideoPointerCancel = (event: ReactPointerEvent<HTMLElement>): void => {
    this.gestures.handleVideoPointerCancel(event)
  }

  onSeekStart = (): void => {
    this.gestures.onSeekStart()
  }

  onSeekPreview = (time: number): void => {
    this.gestures.onSeekPreview(time)
  }

  onSeekCommit = (time: number): void => {
    this.gestures.onSeekCommit(time)
  }

  toggleMute = (): void => {
    this.gestures.toggleMute()
  }

  changeVolume = (value: number): void => {
    this.gestures.changeVolume(value)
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
    const data = await this.fetchInfo(this.currentEpisodeNum)
    if (!data) {
      this.resolving = false
      this.emit()
      return
    }
    this.episode = { title: data.episode.title, thumbnail: data.episode.thumbnail, sources: data.episode.sources }
    this.emit()
    this.loadEpisodeSource()
  }

  private async fetchInfo(epNum: number): Promise<EpisodeInfo | null> {
    for (let attempt = 0; attempt < INFO_ATTEMPTS; attempt++) {
      if (attempt > 0) await delay(INFO_RETRY_DELAY_MS)
      try {
        const data = await fetchEpisodeInfo(this.props.malId, epNum)
        if (data) return data
      } catch {}
    }
    return null
  }

  unmount = (): void => {
    if (!this.mounted) return
    this.mounted = false
    void this.progressTracker.save()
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
    this.countdown.cancel()
    this.controls.clearIdle()
    this.progressTracker.clearPlaybackTimers()
    this.gestures.dispose()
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
