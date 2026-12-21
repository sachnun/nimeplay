export function hasFiniteDuration(video: HTMLVideoElement | null | undefined): boolean {
  return Boolean(video?.duration && Number.isFinite(video.duration))
}

export function bufferedEndAt(video: HTMLVideoElement): number {
  const ranges = video.buffered
  const time = video.currentTime
  let end = 0
  for (let i = 0; i < ranges.length; i++) {
    if (ranges.start(i) > time) break
    end = ranges.end(i)
  }
  return Math.max(end, time)
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = Math.floor(seconds % 60)
  const paddedMinutes = String(minutes).padStart(hours > 0 ? 2 : 1, '0')
  const paddedSeconds = String(remainingSeconds).padStart(2, '0')
  if (hours === 0) return `${minutes}:${paddedSeconds}`
  return `${hours}:${paddedMinutes}:${paddedSeconds}`
}
