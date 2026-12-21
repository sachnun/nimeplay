import { lockPlayerOrientation } from '@/player/interaction'

export interface FullscreenHost {
  readonly container: () => HTMLDivElement | null
  readonly isFullscreen: () => boolean
  readonly setFullscreen: (value: boolean) => void
  readonly onEntered: () => void
  readonly onExited: () => void
  readonly emit: () => void
}

export class FullscreenController {
  constructor(private readonly host: FullscreenHost) {}

  async exit(): Promise<void> {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen()
      } catch (error) {
        console.warn('exitFullscreen failed', error)
      }
    }
    this.host.setFullscreen(false)
    this.host.onExited()
    await lockPlayerOrientation('portrait')
    this.host.emit()
  }

  toggle = async (): Promise<void> => {
    const element = this.host.container()
    if (!element) return
    if (this.host.isFullscreen() || document.fullscreenElement) {
      await this.exit()
      return
    }
    try {
      await element.requestFullscreen()
    } catch (error) {
      console.warn('requestFullscreen failed', error)
    }
    await lockPlayerOrientation('landscape')
    if (document.fullscreenElement || this.host.isFullscreen()) {
      this.host.setFullscreen(true)
      this.host.onEntered()
    }
    this.host.emit()
  }

  handleFullscreenChange = (): void => {
    const fullscreen = Boolean(document.fullscreenElement)
    this.host.setFullscreen(fullscreen)
    if (fullscreen) this.host.onEntered()
    else {
      this.host.onExited()
      void lockPlayerOrientation('portrait')
    }
    this.host.emit()
  }
}
