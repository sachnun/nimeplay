import { setMediaHandler } from '@/player/media-session'

const DEFAULT_SEEK_OFFSET = 10

export interface MediaHandlerTargets {
  play(): void
  pause(): void
  seekBackward(offset: number): void
  seekForward(offset: number): void
  previousTrack(): void
  nextTrack(): void
}

export function installMediaHandlers(targets: MediaHandlerTargets): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
  setMediaHandler('play', () => targets.play())
  setMediaHandler('pause', () => targets.pause())
  setMediaHandler('seekbackward', details => targets.seekBackward(details.seekOffset ?? DEFAULT_SEEK_OFFSET))
  setMediaHandler('seekforward', details => targets.seekForward(details.seekOffset ?? DEFAULT_SEEK_OFFSET))
  setMediaHandler('previoustrack', () => targets.previousTrack())
  setMediaHandler('nexttrack', () => targets.nextTrack())
}
