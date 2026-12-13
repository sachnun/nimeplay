export interface CountdownHost {
  readonly isFullscreen: () => boolean
  readonly hasNext: () => boolean
  readonly goNext: () => void
  readonly emit: () => void
}

export class AutoNextCountdown {
  countdown: number | null = null

  private timer: ReturnType<typeof setInterval> | null = null

  constructor(private readonly host: CountdownHost) {}

  cancel(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.countdown = null
  }

  start(): void {
    this.countdown = 5
    this.timer = setInterval(() => {
      if (this.countdown === null) return
      if (!this.host.isFullscreen()) return this.cancel()
      if (this.countdown <= 1) this.host.goNext()
      else this.countdown -= 1
      this.host.emit()
    }, 1000)
    this.host.emit()
  }
}
