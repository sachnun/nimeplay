const SIGNED_URL_TTL_MS = 2 * 60 * 60 * 1000
const EXPIRY_SKEW_MS = 30 * 1000

export function isValidMediaKey(mediaKey: string): boolean {
  return /^[A-Za-z0-9_-]{6,}$/.test(mediaKey)
}

export function gphotoHlsUrl(mediaKey: string, contentVersion?: number | null): string {
  if (!isValidMediaKey(mediaKey)) throw new Error('invalid gphoto media key')
  const encoded = encodeURIComponent(mediaKey)
  const version = contentVersion && contentVersion > 0 ? `iv${contentVersion}-` : ''
  return `https://lh3.googleusercontent.com/p/${encoded}=${version}mm,hls-vm`
}

export function gphotoVideoFormat(height?: number | null): 'm18' | 'm22' | 'm37' {
  if (height && height > 720) return 'm37'
  if (height && height > 480) return 'm22'
  if (height && height > 0) return 'm18'
  return 'm22'
}

export function gphotoVideoUrl(
  mediaKey: string,
  contentVersion?: number | null,
  height?: number | null,
): string {
  if (!isValidMediaKey(mediaKey)) throw new Error('invalid gphoto media key')
  const encoded = encodeURIComponent(mediaKey)
  const version = contentVersion && contentVersion > 0 ? `iv${contentVersion}-` : ''
  return `https://lh3.googleusercontent.com/p/${encoded}=${version}${gphotoVideoFormat(height)}`
}

export function isGphotoPlaybackUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:') return false
    return (
      url.hostname === 'googleusercontent.com' ||
      url.hostname.endsWith('.googleusercontent.com') ||
      url.hostname === 'googlevideo.com' ||
      url.hostname.endsWith('.googlevideo.com')
    )
  } catch {
    return false
  }
}

export function needsGphotoBearer(url: string): boolean {
  try {
    const hostname = new URL(url).hostname
    return hostname === 'googleusercontent.com' || hostname.endsWith('.googleusercontent.com')
  } catch {
    return false
  }
}

function numericExpiry(url: string): number | null {
  try {
    const parsed = new URL(url)
    for (const key of ['expire', 'expires', 'exp']) {
      const raw = parsed.searchParams.get(key)
      if (!raw) continue
      const value = Number(raw)
      if (!Number.isFinite(value) || value <= 0) continue
      return value > 1e12 ? value : value * 1000
    }
  } catch {
    return null
  }
  return null
}

export function gphotoSignedUrlTtlMs(url: string, now = Date.now()): number {
  const expiry = numericExpiry(url)
  if (expiry === null) return SIGNED_URL_TTL_MS
  return Math.max(0, Math.min(SIGNED_URL_TTL_MS, expiry - now - EXPIRY_SKEW_MS))
}
