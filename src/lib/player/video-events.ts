export interface VideoEventHandlers {
  readonly onPlay: () => void
  readonly onPause: () => void
  readonly onPlaying: () => void
  readonly onEnded: () => void
  readonly onTimeUpdate: (video: HTMLVideoElement) => void
  readonly onDurationChange: (video: HTMLVideoElement) => void
  readonly onProgress: (video: HTMLVideoElement) => void
  readonly onVolumeChange: (video: HTMLVideoElement) => void
}

export function registerVideoEvents(video: HTMLVideoElement, handlers: VideoEventHandlers): () => void {
  const handleTimeUpdate = () => handlers.onTimeUpdate(video)
  const handleDurationChange = () => handlers.onDurationChange(video)
  const handleProgress = () => handlers.onProgress(video)
  const handleVolumeChange = () => handlers.onVolumeChange(video)
  video.addEventListener('play', handlers.onPlay)
  video.addEventListener('pause', handlers.onPause)
  video.addEventListener('playing', handlers.onPlaying)
  video.addEventListener('ended', handlers.onEnded)
  video.addEventListener('timeupdate', handleTimeUpdate)
  video.addEventListener('durationchange', handleDurationChange)
  video.addEventListener('progress', handleProgress)
  video.addEventListener('volumechange', handleVolumeChange)
  return () => {
    video.removeEventListener('play', handlers.onPlay)
    video.removeEventListener('pause', handlers.onPause)
    video.removeEventListener('playing', handlers.onPlaying)
    video.removeEventListener('ended', handlers.onEnded)
    video.removeEventListener('timeupdate', handleTimeUpdate)
    video.removeEventListener('durationchange', handleDurationChange)
    video.removeEventListener('progress', handleProgress)
    video.removeEventListener('volumechange', handleVolumeChange)
  }
}
