interface LinkCache {
  match(request: Request): Promise<Response | undefined>
  put(request: Request, response: Response): Promise<void>
}

export interface StreamLink {
  url: string
  headers?: Record<string, string>
  megaKey?: string
  expires: number
}

const LINK_ORIGIN = 'https://stream-links.internal'
const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const ID_LENGTH = 10
const ID_PATTERN = /^[a-zA-Z0-9]{10}$/
const MEMORY_MAX = 8192
export const SHORT_LINK_TTL_MS = 12 * 60 * 60 * 1000

const memory = new Map<string, StreamLink>()

function linkCache(): LinkCache | null {
  const global = globalThis as { caches?: { default?: LinkCache } }
  return global.caches?.default ?? null
}

function linkRequest(id: string): Request {
  return new Request(`${LINK_ORIGIN}/${id}`, { method: 'GET' })
}

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH))
  return [...bytes].map(byte => ID_ALPHABET[byte % ID_ALPHABET.length]).join('')
}

function prune(now: number): void {
  for (const [id, entry] of memory) if (entry.expires <= now) memory.delete(id)
  while (memory.size > MEMORY_MAX) {
    const oldest = memory.keys().next()
    if (oldest.done) return
    memory.delete(oldest.value)
  }
}

function readShared(id: string): Promise<StreamLink | null> {
  const cache = linkCache()
  if (!cache) return Promise.resolve(null)
  return cache
    .match(linkRequest(id))
    .then(async hit => {
      if (!hit) return null
      const body = (await hit.json().catch(() => null)) as StreamLink | null
      if (!body?.url || typeof body.expires !== 'number') return null
      return body
    })
    .catch(() => null)
}

function writeShared(id: string, link: StreamLink, ttlMs: number): Promise<void> {
  const cache = linkCache()
  if (!cache) return Promise.resolve()
  const response = new Response(JSON.stringify(link), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': `max-age=${Math.max(1, Math.floor(ttlMs / 1000))}`,
    },
  })
  return cache
    .put(linkRequest(id), response)
    .then(() => undefined)
    .catch(() => undefined)
}

export function isShortLinkId(value: string): boolean {
  return ID_PATTERN.test(value)
}

export function rememberStreamLink(
  url: string,
  headers?: Record<string, string>,
  megaKey?: string,
  ttlMs: number = SHORT_LINK_TTL_MS,
): Promise<string> {
  if (!url) throw new Error('stream link needs a url')
  const link: StreamLink = { url, expires: Date.now() + ttlMs }
  if (headers && Object.keys(headers).length > 0) link.headers = headers
  if (megaKey) link.megaKey = megaKey
  const id = randomId()
  memory.set(id, link)
  prune(Date.now())
  return writeShared(id, link, ttlMs).then(() => id)
}

export function recallStreamLink(id: string): Promise<StreamLink | null> {
  const link = memory.get(id)
  if (link) {
    if (link.expires > Date.now()) return Promise.resolve(link)
    memory.delete(id)
  }
  return readShared(id).then(shared => {
    if (!shared || shared.expires <= Date.now()) return null
    memory.set(id, shared)
    return shared
  })
}

export function clearStreamLinks(): void {
  memory.clear()
}
