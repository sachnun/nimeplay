export function setMediaPlaybackState(playing: boolean): void {
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator)
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
}

export function setMediaHandler(action: MediaSessionAction, handler: MediaSessionActionHandler | null): void {
  try {
    navigator.mediaSession.setActionHandler(action, handler)
  } catch (error) {
    console.warn('mediaSession.setActionHandler failed', error)
  }
}

export function mediaArtwork(title: string, fallback: string | null | undefined): MediaImage[] {
  const url = title || fallback
  if (!url) return []
  let src = url
  try {
    src = new URL(url, window.location.href).href
  } catch {}
  return [96, 192, 256, 384, 512].map(size => ({ src, sizes: `${size}x${size}`, type: 'image/jpeg' }))
}

export function updateMediaMetadata(options: {
  title: string
  episodeNumber: number
  album: string
  artwork: MediaImage[]
}): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
  navigator.mediaSession.metadata = new MediaMetadata({
    title: options.title,
    artist: `Episode ${options.episodeNumber}`,
    album: options.album,
    artwork: options.artwork,
  })
}
