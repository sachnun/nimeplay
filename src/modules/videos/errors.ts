const MAX_ERROR_LENGTH = 500
const URL_PATTERN = /https?:\/\/[^\s"'<>]+/gi
const SECRET_PARAM_PATTERN = /\b(token|auth|key|signature|sig|expire|expires|password|cookie|authorization)=[^&\s"']+/gi
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi
const AUTH_HEADER_PATTERN = /\b(authorization|cookie)\s*:\s*[^\n]+/gi

export class MissingVideoError extends Error {
  readonly reason: 'episode_missing' | 'mirrors_empty'

  constructor(reason: 'episode_missing' | 'mirrors_empty', message: string) {
    super(message)
    this.name = 'MissingVideoError'
    this.reason = reason
  }
}

export function sanitizeErrorMessage(error: unknown): string {
  if (error instanceof MissingVideoError) return error.message
  const raw = error instanceof Error ? error.message : String(error)
  const cleaned = raw
    .replace(URL_PATTERN, '[url]')
    .replace(BEARER_PATTERN, 'Bearer [redacted]')
    .replace(AUTH_HEADER_PATTERN, '$1: [redacted]')
    .replace(SECRET_PARAM_PATTERN, '$1=[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
  return (cleaned || 'unknown error').slice(0, MAX_ERROR_LENGTH)
}
