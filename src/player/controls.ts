import { START_CONTROLS_IDLE_MS, controlsIdleMs } from '@/player/interaction'

export interface ControlsHost {
  readonly isPlaying: () => boolean
  readonly isSeeking: () => boolean
  readonly speedBoost: () => boolean
  readonly videoPaused: () => boolean | null
  readonly emit: () => void
}

export class ControlsAutoHide {
  showControls = true
  showEpisodes = false

  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private pendingStartHide = false

  constructor(private readonly host: ControlsHost) {}

  get visible(): boolean {
    return !this.host.speedBoost() && (this.showControls || !this.host.isPlaying())
  }

  clearIdle(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = null
  }

  hideNow(): void {
    this.showControls = false
    this.showEpisodes = false
    this.clearIdle()
  }

  showPaused(): void {
    this.showControls = true
    this.clearIdle()
  }

  prepareStartHide(): void {
    this.pendingStartHide = true
  }

  onPlaybackStarted(): void {
    if (this.pendingStartHide) {
      this.pendingStartHide = false
      this.resetIdle(START_CONTROLS_IDLE_MS)
    } else this.resetIdle()
  }

  resetIdle(ms = controlsIdleMs()): void {
    if (this.host.speedBoost()) {
      this.hideNow()
      this.host.emit()
      return
    }
    this.showControls = true
    this.clearIdle()
    this.idleTimer = setTimeout(() => this.hideIfIdle(), ms)
    this.host.emit()
  }

  toggle(): void {
    if (this.host.speedBoost() || this.showControls) {
      this.hideNow()
      this.host.emit()
      return
    }
    this.resetIdle()
  }

  toggleEpisodes(): void {
    this.showEpisodes = !this.showEpisodes
    if (this.showEpisodes) this.clearIdle()
    else this.resetIdle()
    this.host.emit()
  }

  private shouldHideOnIdle(): boolean {
    return !this.host.isSeeking() && !this.showEpisodes && this.host.videoPaused() === false
  }

  private hideIfIdle(): void {
    if (this.shouldHideOnIdle()) {
      this.hideNow()
      this.host.emit()
    }
  }
}
