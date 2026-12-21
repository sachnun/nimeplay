export const CONTROLS_IDLE_MS = 3000
const MOBILE_CONTROLS_IDLE_MS = 5000
export const START_CONTROLS_IDLE_MS = 1200
const CENTER_ICON_PX = 64
const CENTER_MARGIN_PX = 32
export const CENTER_HIT_PX = CENTER_ICON_PX + CENTER_MARGIN_PX * 2
const CENTER_BAND_RATIO = 0.3
export const RECOVERY_COOLDOWN_MS = 5000
const SWIPE_THRESHOLD_PX = 48

export type SeekIndicator = { side: 'left' | 'right'; seconds: number } | null
export type TapZone = 'left' | 'center' | 'right'
type SwipeDirection = 'up' | 'down' | 'left' | 'right'

export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!target) return false
  const element = target as Partial<HTMLElement>
  if (!element.tagName) return false
  if (element.isContentEditable) return true
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName)) return true
  return Boolean(element.closest?.('a, button, [role="button"], [role="slider"]'))
}

export function isHiddenSeekBarActive(
  controlsVisible: boolean,
  hasSeekIndicator: boolean,
  overlayDragging: boolean,
): boolean {
  return overlayDragging || (hasSeekIndicator && !controlsVisible)
}

export function controlsIdleMs(): number {
  if (typeof window === 'undefined') return CONTROLS_IDLE_MS
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches ? MOBILE_CONTROLS_IDLE_MS : CONTROLS_IDLE_MS
}

export function shouldSkipSegment(
  skipTime: { interval: { startTime: number; endTime: number } },
  time: number,
): boolean {
  return time >= skipTime.interval.startTime && time < skipTime.interval.endTime - 1
}

export function attachNativeSource(video: HTMLVideoElement, url: string, onVideoError: () => void): void {
  video.addEventListener('error', onVideoError, { once: true })
  video.src = url
  video.load()
}

export async function lockPlayerOrientation(orientation: 'landscape' | 'portrait'): Promise<void> {
  try {
    if (orientation === 'landscape')
      await (screen.orientation as unknown as { lock: (o: string) => Promise<void> }).lock('landscape')
    else (screen.orientation as unknown as { unlock: () => void }).unlock()
  } catch (error) {
    console.warn('screen.orientation lock/unlock failed', error)
  }
}

export function getZone(clientX: number, el: HTMLElement): TapZone {
  const box = el.getBoundingClientRect()
  if (!box || box.width <= 0 || box.height <= 0) return 'center'
  const ratio = (clientX - box.left) / box.width
  if (ratio < CENTER_BAND_RATIO) return 'left'
  if (ratio < 1 - CENTER_BAND_RATIO) return 'center'
  return 'right'
}

export function getSwipeDirection(
  dx: number,
  dy: number,
  threshold = SWIPE_THRESHOLD_PX,
): SwipeDirection | null {
  const absX = Math.abs(dx)
  const absY = Math.abs(dy)
  if (absX < threshold && absY < threshold) return null
  if (absY >= absX) return dy < 0 ? 'up' : 'down'
  return dx < 0 ? 'left' : 'right'
}

export function isInCenterHitbox(clientX: number, clientY: number, el: HTMLElement): boolean {
  const box = el.getBoundingClientRect()
  if (!box || box.width <= 0 || box.height <= 0) return false
  const dx = clientX - (box.left + box.width / 2)
  const dy = clientY - (box.top + box.height / 2)
  return Math.abs(dx) <= CENTER_HIT_PX / 2 && Math.abs(dy) <= CENTER_HIT_PX / 2
}

export function clearAnyTimer(timer: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval> | null): void {
  if (timer) clearTimeout(timer)
}
