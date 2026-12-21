export interface VideoProbe {
  width: number
  height: number
  bitrateKbps: number
  durationMs: number
  sizeBytes: number
  videoCodec: string
  audioCodec: string | null
  fps: number
  qualityLabel: string
}

interface FfprobeStream {
  codec_type?: string
  codec_name?: string
  width?: number
  height?: number
  duration?: string | number
  bit_rate?: string | number
  r_frame_rate?: string
  avg_frame_rate?: string
  disposition?: { attached_pic?: number }
}

interface FfprobeFormat {
  duration?: string | number
  size?: string | number
  bit_rate?: string | number
}

export interface FfprobeOutput {
  streams?: FfprobeStream[]
  format?: FfprobeFormat
}

function positive(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

function parseFps(value: string | undefined): number {
  if (!value) return 0
  const [num, den] = value.split('/')
  const numerator = Number(num)
  const denominator = den === undefined ? 1 : Number(den)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0
  return Math.round((numerator / denominator) * 1000) / 1000
}

export function parseFfprobeOutput(input: string | FfprobeOutput): VideoProbe | null {
  let parsed: FfprobeOutput
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input) as FfprobeOutput
    } catch {
      return null
    }
  } else {
    parsed = input
  }
  const streams = Array.isArray(parsed.streams) ? parsed.streams : []
  const video = streams.find(stream => stream.codec_type === 'video' && !stream.disposition?.attached_pic)
  if (!video) return null
  const width = positive(video.width)
  const height = positive(video.height)
  if (width <= 0 || height <= 0) return null
  const durationSeconds = positive(parsed.format?.duration) || positive(video.duration)
  if (durationSeconds <= 0) return null
  const durationMs = Math.round(durationSeconds * 1000)
  const sizeBytes = Math.round(positive(parsed.format?.size))
  const formatBitrate = positive(parsed.format?.bit_rate)
  const streamBitrate = positive(video.bit_rate)
  const computedBitrate = sizeBytes > 0 ? (sizeBytes * 8) / durationSeconds : 0
  const bitrate = formatBitrate || streamBitrate || computedBitrate
  if (bitrate <= 0) return null
  const audio = streams.find(stream => stream.codec_type === 'audio')
  return {
    width,
    height,
    bitrateKbps: Math.round(bitrate / 1000),
    durationMs,
    sizeBytes,
    videoCodec: video.codec_name || 'unknown',
    audioCodec: audio?.codec_name || null,
    fps: parseFps(video.avg_frame_rate) || parseFps(video.r_frame_rate),
    qualityLabel: `${height}p`,
  }
}

export function compareProbes(a: VideoProbe, b: VideoProbe): number {
  if (a.height !== b.height) return a.height - b.height
  if (a.width !== b.width) return a.width - b.width
  if (a.bitrateKbps !== b.bitrateKbps) return a.bitrateKbps - b.bitrateKbps
  if (a.fps !== b.fps) return Math.round(a.fps * 1000) - Math.round(b.fps * 1000)
  return a.durationMs - b.durationMs
}

export function selectBestProbe<T extends { probe: VideoProbe }>(candidates: T[]): T | null {
  let best: T | null = null
  for (const candidate of candidates) {
    if (!best || compareProbes(candidate.probe, best.probe) > 0) best = candidate
  }
  return best
}
