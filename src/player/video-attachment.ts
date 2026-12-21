import { attachNativeSource } from '@/player/interaction'
import { HlsSourceLoader } from '@/player/hls-source-loader'
import { LOADING_LOAD_VIDEO } from '@/player/loading-messages'
import { PLAYER_STALL_TIMEOUT_MS } from '@/player/constants'

export interface VideoAttachmentHost {
  readonly video: () => HTMLVideoElement | null
  readonly sourceUrl: () => string | null
  readonly sourceKind: () => 'hls' | 'file' | null
  readonly canRecoverNow: () => boolean
  readonly triggerFallback: () => void
  readonly setLoadingMessage: (message: string) => void
  readonly setVideoLoading: (loading: boolean) => void
  readonly videoLoading: () => boolean
  readonly onReady: (video: HTMLVideoElement) => void
  readonly emit: () => void
}

export class VideoAttachment {
  private readonly hls: HlsSourceLoader
  private cleanup: (() => void) | null = null

  constructor(private readonly host: VideoAttachmentHost) {
    this.hls = new HlsSourceLoader({
      canRecoverNow: host.canRecoverNow,
      triggerFallback: host.triggerFallback,
    })
  }

  setMaxBufferLength(length: number): void {
    this.hls.setMaxBufferLength(length)
  }

  handleVideoError(): void {
    this.hls.handleVideoError(this.host.video()?.error ?? null)
  }

  detach(): void {
    this.cleanup?.()
    this.cleanup = null
    this.hls.destroy()
  }

  private attachSource(
    video: HTMLVideoElement,
    url: string,
    kind: 'hls' | 'file' | null,
    handleError: () => void,
  ): Promise<void> {
    if (kind === 'hls') return this.hls.attach(video, url, handleError)
    attachNativeSource(video, url, handleError)
    return Promise.resolve()
  }

  async apply(): Promise<void> {
    const video = this.host.video()
    const url = this.host.sourceUrl()
    if (!video) return
    if (!url) {
      this.hls.destroy()
      try {
        video.pause()
        video.removeAttribute('src')
        video.load()
      } catch {}
      return
    }
    this.host.setLoadingMessage(LOADING_LOAD_VIDEO)
    this.host.setVideoLoading(true)
    this.host.emit()
    this.hls.destroy()

    let stallTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      stallTimer = null
      const el = this.host.video()
      if (!el || !this.host.videoLoading()) return
      if (el.readyState >= 2 || !el.paused) this.host.setVideoLoading(false)
      else this.host.triggerFallback()
      this.host.emit()
    }, PLAYER_STALL_TIMEOUT_MS)
    const clearStallTimer = () => {
      if (stallTimer) clearTimeout(stallTimer)
      stallTimer = null
    }
    const onFirstFrame = () => {
      this.host.setVideoLoading(false)
      clearStallTimer()
      this.host.emit()
    }
    const onVideoError = () => this.handleVideoError()
    video.addEventListener('canplay', onFirstFrame, { once: true })
    video.addEventListener('loadeddata', onFirstFrame, { once: true })
    video.addEventListener('playing', onFirstFrame, { once: true })

    await this.attachSource(video, url, this.host.sourceKind(), onVideoError)

    if (video.readyState >= 2 || !video.paused) this.host.setVideoLoading(false)
    if (!this.host.videoLoading()) clearStallTimer()
    const onReady = () => this.host.onReady(video)
    video.addEventListener('canplay', onReady)
    this.cleanup = () => {
      video.removeEventListener('canplay', onFirstFrame)
      video.removeEventListener('loadeddata', onFirstFrame)
      video.removeEventListener('playing', onFirstFrame)
      video.removeEventListener('canplay', onReady)
      video.removeEventListener('error', onVideoError)
      clearStallTimer()
      this.hls.destroy()
    }
    this.host.emit()
  }
}
