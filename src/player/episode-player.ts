import type { PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from 'react'
import { fetchEpisodeInfo, fetchEpisodeStream } from '@/actions/player'
import type { EpisodeInfo, EpisodeMeta, SkipTime } from '@/shared/types/player'
import { fetchSkipTimes } from '@/player/skip'
import { attachNativeSource, lockPlayerOrientation, shouldSkipSegment, type SeekIndicator } from '@/player/dom'
import { bufferedEndAt, findDefaultQuality, hasFiniteDuration, listQualityLevels } from '@/player/media'
import { ControlsVisibility } from '@/player/controls'
import { GestureController, SEEK_FIRST_STEP, VOLUME_STEP } from '@/player/gestures'
import { createPlayerKeyHandler } from '@/player/keys'
import { HlsAttachment } from '@/player/hls-player'
import { AutoNextCountdown } from '@/player/countdown'
import { ProgressTracker } from '@/player/progress'
import { registerVideoEvents } from '@/player/video-events'
import { mediaArtwork, setMediaPlaybackState, updateMediaMetadata } from '@/player/session'
import { SourceResolution } from '@/player/source-resolution'
import { fetchEpisodeInfoWithRetry } from '@/player/episode-info'
import { installMediaHandlers } from '@/player/media-controls'

import { LOADING_LOAD_VIDEO, LOADING_PREPARE_EPISODE, LOADING_PREPARE_PLAYER } from '@/player/messages'
import { episodePath } from '@/shared/navigation'
import { SITE_NAME } from '@/shared/site'
import { PLAYER_STALL_TIMEOUT_MS } from '@/player/constants'
import { pullAnimeProgress } from '@/shared/progress-sync'
import { getAutoSkip, getEpisodeStatus, progressKey, saveProgress, setAutoSkip } from '@/shared/storage'

export interface EpisodePlayerProps {
  malId: number
  episodeNumber: number
  episode: EpisodeMeta
  episodes: number[]
  animeTitle: string
  animeThumbnail: string
}

type Listener = () => void

interface EpisodePlayerSnapshot {
  episode: EpisodeMeta
  currentEpisodeNum: number
  autoNextCountdown: number | null
  autoSkip: boolean
  controlsVisible: boolean
  isFullscreen: boolean
  isMuted: boolean
  isPlaying: boolean
  isSeeking: boolean
  loadingMessage: string
  nextEpisode: { num: number } | null
  prevEpisode: { num: number } | null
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

export interface PlayerProgressSnapshot {
  bufferedPct: number
  currentTime: number
  duration: number
  progress: number
}

export class EpisodePlayer {
  private readonly props: EpisodePlayerProps
  private readonly onNavigate: (url: string) => void
  private readonly onReplaceUrl: (url: string) => void

  private readonly listeners = new Set<Listener>()
  private readonly progressListeners = new Set<Listener>()
  private readonly progressTracker: ProgressTracker
  private readonly countdown: AutoNextCountdown
  private readonly controls: ControlsVisibility
  private snapshot: EpisodePlayerSnapshot
  private progressSnapshot: PlayerProgressSnapshot

  episode: EpisodeMeta
  currentEpisodeNum: number
  directUrl: string | null = null
  directKind: 'hls' | 'file' | null = null
  resolving = true
  videoLoading = true
  loadingMessage = LOADING_PREPARE_PLAYER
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
  private readonly resolution: SourceResolution
  private autoPlayOnLoad = true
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
    this.episode = { ...props.episode, qualities: [...props.episode.qualities] }
    this.currentEpisodeNum = props.episodeNumber
    this.resolution = new SourceResolution({
      qualities: () => this.episode.qualities,
      fetchStream: quality => fetchEpisodeStream(this.props.malId, this.currentEpisodeNum, quality),
      applyStream: stream => this.activateDirectUrl(stream?.playUrl, stream?.kind ?? null),
      showNative: () => this.showNative,
      videoCurrentTime: () => this.videoRef?.currentTime ?? 0,
      setLoadingMessage: message => {
        this.loadingMessage = message
      },
      setResolving: resolving => {
        this.resolving = resolving
      },
      clearStream: () => {
        this.directUrl = null
        this.directKind = null
      },
      emit: () => this.emit(),
    })
    this.hlsAttachment = new HlsAttachment({
      canRecoverNow: () => this.resolution.canRecoverNow(),
      triggerFallback: () => this.resolution.triggerFallback(),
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
        this.seekRelative(-SEEK_FIRST_STEP)
        this.gestures.showSeekFeedback('left', SEEK_FIRST_STEP)
      },
      seekForward: () => {
        this.seekRelative(SEEK_FIRST_STEP)
        this.gestures.showSeekFeedback('right', SEEK_FIRST_STEP)
      },
      volumeUp: () => this.gestures.changeVolume((this.videoRef?.volume ?? 1) + VOLUME_STEP),
      volumeDown: () => this.gestures.changeVolume((this.videoRef?.volume ?? 1) - VOLUME_STEP),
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
    this.progressSnapshot = this.buildProgressSnapshot()
  }

  private buildSnapshot(): EpisodePlayerSnapshot {
    return {
      episode: this.episode,
      currentEpisodeNum: this.currentEpisodeNum,
      autoNextCountdown: this.countdown.countdown,
      autoSkip: this.autoSkip,
      controlsVisible: this.controls.visible,
      isFullscreen: this.isFullscreen,
      isMuted: this.gestures.isMuted,
      isPlaying: this.isPlaying,
      isSeeking: this.gestures.isSeeking,
      loadingMessage: this.loadingMessage,
      nextEpisode: this.nextEpisode,
      prevEpisode: this.prevEpisode,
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

  private buildProgressSnapshot(): PlayerProgressSnapshot {
    return {
      bufferedPct: this.bufferedPct,
      currentTime: this.currentTime,
      duration: this.duration,
      progress: this.progress,
    }
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot()
    for (const listener of this.listeners) listener()
    this.emitProgress()
  }

  private emitProgress(): void {
    this.progressSnapshot = this.buildProgressSnapshot()
    for (const listener of this.progressListeners) listener()
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): EpisodePlayerSnapshot => this.snapshot

  subscribeProgress = (listener: Listener): (() => void) => {
    this.progressListeners.add(listener)
    return () => {
      this.progressListeners.delete(listener)
    }
  }

  getProgressSnapshot = (): PlayerProgressSnapshot => this.progressSnapshot

  get qualityLevels(): string[] {
    return listQualityLevels(this.episode.qualities)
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
    this.loadingMessage = LOADING_LOAD_VIDEO
    this.videoLoading = true
    this.emit()
    this.hlsAttachment.destroy()
    let stallTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      stallTimer = null
      const el = this.videoRef
      if (!el || !this.videoLoading) return
      if (el.readyState >= 2 || !el.paused) this.videoLoading = false
      else this.resolution.triggerFallback()
      this.emit()
    }, PLAYER_STALL_TIMEOUT_MS)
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

  private artwork(): MediaImage[] {
    return mediaArtwork('', this.props.animeThumbnail)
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
    installMediaHandlers({
      play: () => {
        if (this.videoRef) void this.videoRef.play()
      },
      pause: () => this.videoRef?.pause(),
      seekBackward: offset => this.seekRelative(-offset),
      seekForward: offset => this.seekRelative(offset),
      previousTrack: () => {
        if (this.prevEpisode) this.navigateEpisode(this.prevEpisode.num)
      },
      nextTrack: () => {
        if (this.nextEpisode) this.navigateEpisode(this.nextEpisode.num)
      },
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
    this.emitProgress()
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
        this.emitProgress()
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
    this.loadingMessage = LOADING_PREPARE_PLAYER
    this.controls.prepareStartHide()
    this.resetSkip()
    this.gestures.clear()
    this.emit()

    const pendingReset = (async () => {
      try {
        await pullAnimeProgress(this.props.malId)
        if (epoch !== this.resetEpoch) return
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
    const def = findDefaultQuality(this.episode) ?? this.qualityLevels[0]
    if (!def) {
      this.resolving = false
      this.emit()
      return
    }
    const gate = this.resetSettled
    if (!gate) {
      void this.resolution.play(def)
      return
    }
    void gate
      .catch(() => {})
      .then(() => {
        void this.resolution.play(def)
      })
  }

  retry = (): void => {
    if (this.resolving) return
    if (this.episode.qualities.length === 0) {
      this.resolving = true
      this.loadingMessage = LOADING_PREPARE_PLAYER
      this.emit()
      void this.hydrateEpisodeSources()
      return
    }
    const def = findDefaultQuality(this.episode) ?? this.qualityLevels[0]
    if (!def) return
    void this.resolution.play(def)
  }

  private async loadEpisodeInPlace(epNum: number, shouldAutoPlay = false): Promise<void> {
    this.resolution.invalidate()
    this.resetEpoch++
    this.resolving = true
    this.loadingMessage = LOADING_PREPARE_EPISODE
    this.directUrl = null
    this.directKind = null
    this.autoPlayOnLoad = shouldAutoPlay
    this.progressTracker.resumeTime = 0
    this.resolution.resetCache()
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
    this.episode = { title: data.episode.title, qualities: data.episode.qualities }
    this.currentEpisodeNum = data.episodeNumber
    this.onReplaceUrl(episodePath(this.props.malId, data.episodeNumber))
    document.title = `${data.episode.title} - ${SITE_NAME}`
    this.emit()
    this.loadEpisodeSource()
  }

  navigateEpisode = (epNum: number): void => {
    if (this.isFullscreen) void this.loadEpisodeInPlace(epNum, Boolean(this.videoRef && !this.videoRef.paused))
    else this.onNavigate(episodePath(this.props.malId, epNum))
  }

  cancelAutoNext = (): void => {
    this.countdown.cancel()
  }

  goNextNow = (): void => {
    this.countdown.cancel()
    if (!this.nextEpisode) return
    if (this.isFullscreen) void this.loadEpisodeInPlace(this.nextEpisode.num, true)
    else this.onNavigate(episodePath(this.props.malId, this.nextEpisode.num))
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

  handleCenterButtonTap = (): void => {
    this.gestures.handleCenterButtonTap()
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
      if (this.episode.qualities.length > 0) this.loadEpisodeSource()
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
    this.episode = { title: data.episode.title, qualities: data.episode.qualities }
    this.emit()
    this.loadEpisodeSource()
  }

  private fetchInfo(epNum: number): Promise<EpisodeInfo | null> {
    return fetchEpisodeInfoWithRetry(() => fetchEpisodeInfo(this.props.malId, epNum))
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
    this.resolution.invalidate()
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
