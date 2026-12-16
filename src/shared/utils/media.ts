export const MEDIA_TYPES: Record<string, string> = {
  m3u8: 'application/vnd.apple.mpegurl',
  ts: 'video/mp2t',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4s: 'video/iso.segment',
  aac: 'audio/aac',
  vtt: 'text/vtt',
  key: 'application/octet-stream',
}

export const STREAM_FILE_EXTENSIONS: ReadonlySet<string> = new Set(Object.keys(MEDIA_TYPES))

export const RANGEABLE_MEDIA = /\.(mp4|m4v|webm|mkv|mov)$/i
