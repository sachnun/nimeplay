const BLOCKED_DESTINATIONS = new Set(['document', 'iframe', 'frame', 'embed', 'object'])

export function allowsStreamRequest(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site')
  if (site !== null && site.toLowerCase() !== 'same-origin') return false
  const mode = request.headers.get('sec-fetch-mode')
  if (mode !== null && mode.toLowerCase() === 'navigate') return false
  const destination = request.headers.get('sec-fetch-dest')
  if (destination !== null && BLOCKED_DESTINATIONS.has(destination.toLowerCase())) return false
  return true
}
