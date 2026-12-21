import type Hls from 'hls.js'
import { attachNativeSource } from '@/player/interaction'
import { loadHls } from '@/player/hls'

interface HlsHost {
  readonly canRecoverNow: () => boolean
  readonly triggerFallback: () => void
}

export class HlsSourceLoader {
  private hls: Hls | null = null

  constructor(private readonly host: HlsHost) {}

  destroy(): void {
    if (!this.hls) return
    this.hls.destroy()
    this.hls = null
  }

  setMaxBufferLength(length: number): void {
    if (this.hls) this.hls.config.maxBufferLength = length
  }

  handleVideoError(mediaError: MediaError | null): void {
    if (this.hls && mediaError && mediaError.code === MediaError.MEDIA_ERR_DECODE) {
      if (this.host.canRecoverNow()) this.hls.recoverMediaError()
      return
    }
    this.host.triggerFallback()
  }

  async attach(video: HTMLVideoElement, url: string, handleError: () => void): Promise<void> {
    const HlsModule = (await loadHls()).default
    if (HlsModule.isSupported()) {
      const instance = new HlsModule({ maxBufferLength: 60, maxMaxBufferLength: 120 })
      this.hls = instance
      instance.loadSource(url)
      instance.attachMedia(video)
      instance.on(HlsModule.Events.ERROR, (_: unknown, data: { fatal?: boolean; type?: string }) => {
        if (!data.fatal) return
        if (data.type === 'mediaError' && this.host.canRecoverNow()) {
          instance.recoverMediaError()
          return
        }
        if (data.type === 'networkError' && video.currentTime > 0 && this.host.canRecoverNow()) {
          instance.startLoad()
          return
        }
        this.host.triggerFallback()
      })
      return
    }
    if (video.canPlayType('application/vnd.apple.mpegurl')) return attachNativeSource(video, url, handleError)
    this.host.triggerFallback()
  }
}
