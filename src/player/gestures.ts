import type { PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from 'react'
import type { ControlsAutoHide } from '@/player/controls'
import { getSwipeDirection, getZone, isInCenterHitbox, type SeekIndicator, type TapZone } from '@/player/interaction'
import {
  MOUSE_MOVE_THRESHOLD_PX,
  LONG_PRESS_MS,
  PREVIEW_SEEK_MS,
  SEEK_FEEDBACK_MS,
  TAP_GUARD_MS,
  TOUCH_MOVE_THRESHOLD_PX,
} from '@/player/constants'

export interface GestureHost {
  readonly video: () => HTMLVideoElement | null
  readonly duration: () => number
  readonly currentTime: () => number
  readonly setCurrentTime: (time: number) => void
  readonly emit: () => void
  readonly controls: ControlsAutoHide
  readonly setMaxBufferLength: (length: number) => void
  readonly togglePlay: () => void
  readonly seekTo: (time: number) => void
  readonly seekRelative: (delta: number) => void
  readonly toggleFullscreen: () => Promise<void>
  readonly exitFullscreen: () => Promise<void>
  readonly isFullscreen: () => boolean
}

export const SPEED_BOOST_RATE = 2
export const SEEK_FIRST_STEP = 5
export const SEEK_SPAM_STEP = 10
export const VOLUME_STEP = 0.1

export class GestureController {
  isSeeking = false
  seekIndicator: SeekIndicator = null
  seekIndicatorKey = 0
  volume = 1
  isMuted = false
  volumeIndicator: { volume: number; isMuted: boolean } | null = null
  speedBoost = false
  wasLongPress = false

  private volumeIndicatorTimer: ReturnType<typeof setTimeout> | null = null
  private seekIndicatorTimer: ReturnType<typeof setTimeout> | null = null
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
  private touchLastX = 0
  private touchLastY = 0
  private touchMoved = false
  private swipeTracking = false
  private swipeStartX = 0
  private swipeStartY = 0
  private swipeLastX = 0
  private swipeLastY = 0
  private mouseDown = false
  private mouseDownZone: TapZone = 'center'
  private mouseDownInCenterHitbox = false
  private mouseDownX = 0
  private mouseDownY = 0
  private mousePointerId: number | null = null

  constructor(private readonly host: GestureHost) {}

  toggleMute(): void {
    const video = this.host.video()
    if (video) video.muted = !video.muted
    this.showVolumeIndicator()
  }

  changeVolume(value: number): void {
    const clamped = Math.max(0, Math.min(1, value))
    this.volume = clamped
    if (clamped > 0) this.isMuted = false
    const video = this.host.video()
    if (!video) return
    video.volume = clamped
    if (video.muted && clamped > 0) video.muted = false
    this.showVolumeIndicator()
    this.host.emit()
  }

  syncVolume(video: HTMLVideoElement): void {
    this.volume = video.volume
    this.isMuted = video.muted
    this.host.emit()
  }

  showSeekFeedback(side: 'left' | 'right', seconds: number): void {
    if (this.seekIndicatorTimer) clearTimeout(this.seekIndicatorTimer)
    this.seekAccumulator += seconds
    this.seekIndicator = { side, seconds: this.seekAccumulator }
    this.seekIndicatorKey++
    this.seekIndicatorTimer = setTimeout(() => {
      this.seekIndicator = null
      this.seekAccumulator = 0
      this.host.emit()
    }, SEEK_FEEDBACK_MS)
    this.host.emit()
  }

  onSeekStart = (): void => {
    this.cancelPreview()
    this.isSeeking = true
    this.host.controls.showPaused()
    this.host.emit()
  }

  onSeekPreview = (time: number): void => {
    const clamped = this.clampSeekTime(time)
    if (clamped === null) return
    this.host.setCurrentTime(clamped)
    this.schedulePreview()
    this.host.emit()
  }

  onSeekCommit = (time: number): void => {
    this.cancelPreview()
    const clamped = this.clampSeekTime(time)
    if (clamped === null) return
    this.host.seekTo(clamped)
    this.isSeeking = false
    this.host.controls.resetIdle()
    this.host.emit()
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
    this.touchLastX = touch.clientX
    this.touchLastY = touch.clientY
    this.touchMoved = false
    this.touchTracking = true
    if (this.touchDownZone === 'right' && this.speedCanStart()) this.speedStartTimer()
  }

  handleVideoTouchMove = (event: ReactTouchEvent<HTMLElement>): void => {
    if (!this.touchTracking || event.touches.length !== 1) return
    const touch = event.touches[0]
    if (!touch) return
    this.touchLastX = touch.clientX
    this.touchLastY = touch.clientY
    if (Math.hypot(touch.clientX - this.touchStartX, touch.clientY - this.touchStartY) > TOUCH_MOVE_THRESHOLD_PX) {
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
      }, TAP_GUARD_MS)
      return
    }
    this.speedCancelTimer()
    if (this.touchMoved) {
      const touch = event.changedTouches[0]
      const endX = touch ? touch.clientX : this.touchLastX
      const endY = touch ? touch.clientY : this.touchLastY
      if (this.handleVerticalSwipe(endX - this.touchStartX, endY - this.touchStartY) && event.cancelable)
        event.preventDefault()
      return
    }
    if (event.cancelable) event.preventDefault()
    this.handleZoneTap(this.touchDownZone, this.touchInCenterHitbox)
  }

  handleFullscreenSwipeStart = (event: ReactTouchEvent<HTMLElement>): void => {
    if (event.touches.length !== 1) {
      this.swipeTracking = false
      return
    }
    const touch = event.touches[0]
    if (!touch) return
    this.swipeStartX = touch.clientX
    this.swipeStartY = touch.clientY
    this.swipeLastX = touch.clientX
    this.swipeLastY = touch.clientY
    this.swipeTracking = true
  }

  handleFullscreenSwipeMove = (event: ReactTouchEvent<HTMLElement>): void => {
    if (!this.swipeTracking || event.touches.length !== 1) return
    const touch = event.touches[0]
    if (!touch) return
    this.swipeLastX = touch.clientX
    this.swipeLastY = touch.clientY
  }

  handleFullscreenSwipeEnd = (event: ReactTouchEvent<HTMLElement>): void => {
    if (!this.swipeTracking) return
    this.swipeTracking = false
    const touch = event.changedTouches[0]
    const endX = touch ? touch.clientX : this.swipeLastX
    const endY = touch ? touch.clientY : this.swipeLastY
    if (this.handleVerticalSwipe(endX - this.swipeStartX, endY - this.swipeStartY) && event.cancelable)
      event.preventDefault()
  }

  handleFullscreenSwipeCancel = (): void => {
    this.swipeTracking = false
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
      }, TAP_GUARD_MS)
      return
    }
    this.speedCancelTimer()
    if (Math.hypot(event.clientX - this.mouseDownX, event.clientY - this.mouseDownY) > MOUSE_MOVE_THRESHOLD_PX) return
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

  handleCenterButtonTap = (): void => {
    this.handleZoneTap('center', true)
  }

  clear(): void {
    this.speedCancelTimer()
    this.cancelPreview()
    this.resetFeedback()
    this.clearPendingTap()
    this.touchTracking = false
    this.touchMoved = false
    this.swipeTracking = false
    this.mouseDown = false
    this.mousePointerId = null
    this.speedClear()
    this.isSeeking = false
    this.wasLongPress = false
  }

  dispose(): void {
    this.clear()
    if (this.volumeIndicatorTimer) clearTimeout(this.volumeIndicatorTimer)
    this.volumeIndicatorTimer = null
    this.volumeIndicator = null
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
    this.pendingWasVisible = this.host.controls.showControls
    this.pendingSingleTap = setTimeout(() => {
      const wasVisible = this.pendingWasVisible
      this.pendingSingleTap = null
      this.pendingWasVisible = null
      if (wasVisible !== null && this.host.controls.showControls !== wasVisible) return
      this.host.controls.toggle()
    }, 300)
  }

  private schedulePlayPause(): void {
    this.clearPendingTap()
    this.pendingSingleTap = setTimeout(() => {
      this.pendingSingleTap = null
      this.pendingWasVisible = null
      if (!this.host.controls.visible) return
      this.host.togglePlay()
    }, 300)
  }

  private handleZoneTap(zone: TapZone, withinCenterHitbox = false): void {
    const now = Date.now()
    const isDoubleTap = now - this.lastTap[zone] < 300
    this.lastTap[zone] = now
    if (zone === 'center') {
      if (isDoubleTap) {
        this.clearPendingTap()
        void this.host.toggleFullscreen()
        return
      }
      if (withinCenterHitbox && this.host.controls.visible) this.schedulePlayPause()
      else this.scheduleSingleToggle()
      return
    }
    if (!isDoubleTap) return this.scheduleSingleToggle()
    this.clearPendingTap()
    const step = this.seekAccumulator === 0 ? SEEK_FIRST_STEP : SEEK_SPAM_STEP
    const delta = zone === 'left' ? -step : step
    this.host.seekRelative(delta)
    this.showSeekFeedback(zone, Math.abs(delta))
  }

  private handleVerticalSwipe(dx: number, dy: number): boolean {
    const direction = getSwipeDirection(dx, dy)
    if (direction === 'up') {
      if (!this.host.isFullscreen()) void this.host.toggleFullscreen()
      return true
    }
    if (direction === 'down') {
      if (this.host.isFullscreen()) void this.host.exitFullscreen()
      return true
    }
    return false
  }

  private speedCanStart(): boolean {
    const video = this.host.video()
    return Boolean(video && !video.paused)
  }

  private speedStart = (): void => {
    this.clearPendingTap()
    this.longPressActive = true
    this.wasLongPress = true
    const video = this.host.video()
    if (!video) return
    this.host.setMaxBufferLength(120)
    video.playbackRate = SPEED_BOOST_RATE
    this.host.controls.hideNow()
    this.speedBoost = true
    this.host.emit()
  }

  private speedStop(): void {
    this.longPressActive = false
    const video = this.host.video()
    if (video) video.playbackRate = 1
    this.host.setMaxBufferLength(60)
    this.speedBoost = false
    this.host.emit()
  }

  private speedCancelTimer(): void {
    if (this.longPressTimer) clearTimeout(this.longPressTimer)
    this.longPressTimer = null
  }

  private speedStartTimer(): void {
    this.speedCancelTimer()
    this.longPressTimer = setTimeout(this.speedStart, LONG_PRESS_MS)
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
      const video = this.host.video()
      if (!video) return
      const target = this.host.currentTime()
      if (!Number.isFinite(target)) return
      if (Math.abs(video.currentTime - target) < 0.25) return
      try {
        video.currentTime = target
      } catch (error) {
        console.warn('preview seek failed', error)
      }
    }, PREVIEW_SEEK_MS)
  }

  private clampSeekTime(time: number): number | null {
    if (!Number.isFinite(time)) return null
    return Math.max(0, Math.min(time, this.host.duration() || 0))
  }

  private showVolumeIndicator(): void {
    const video = this.host.video()
    if (!video) return
    if (this.volumeIndicatorTimer) clearTimeout(this.volumeIndicatorTimer)
    this.volumeIndicator = { volume: video.volume, isMuted: video.muted }
    this.volumeIndicatorTimer = setTimeout(() => {
      this.volumeIndicator = null
      this.host.emit()
    }, 1000)
    this.host.emit()
  }
}
