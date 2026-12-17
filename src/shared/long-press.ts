export const LONG_PRESS_MOVE_THRESHOLD_PX = 12

export interface LongPressDetectorOptions {
  duration: number
  onTrigger: () => void
}

export class LongPressDetector {
  private timer: ReturnType<typeof setTimeout> | null = null
  private startX = 0
  private startY = 0
  private active = false
  private suppressClick = false

  constructor(private options: LongPressDetectorOptions) {}

  setTrigger(onTrigger: () => void): void {
    this.options = { ...this.options, onTrigger }
  }

  start(x: number, y: number): void {
    this.clearTimer()
    this.suppressClick = false
    this.startX = x
    this.startY = y
    this.active = true
    this.timer = setTimeout(() => {
      this.timer = null
      this.active = false
      this.suppressClick = true
      this.options.onTrigger()
    }, this.options.duration)
  }

  move(x: number, y: number): void {
    if (!this.active) return
    if (Math.hypot(x - this.startX, y - this.startY) > LONG_PRESS_MOVE_THRESHOLD_PX) this.cancel()
  }

  release(): void {
    if (!this.active) return
    this.clearTimer()
    this.active = false
  }

  cancel(): void {
    if (!this.active) return
    this.clearTimer()
    this.active = false
  }

  consumeClick(): boolean {
    if (!this.suppressClick) return false
    this.suppressClick = false
    return true
  }

  dispose(): void {
    this.clearTimer()
    this.active = false
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }
}
