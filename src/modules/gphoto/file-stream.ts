import { env } from 'cloudflare:workers'
import { getGphotoAccessToken, refreshGphotoAccessToken, type GphotoAccessToken } from '@/modules/gphoto/auth'
import { isGphotoPlaybackUrl, needsGphotoBearer } from '@/modules/gphoto/hls'
import { parseRange } from '@/modules/media/media-range'
import {
  GPHOTO_CHUNK_BYTES,
  GPHOTO_CHUNK_CONCURRENCY,
  GPHOTO_FIRST_CHUNK_BYTES,
  GPHOTO_FREE_CHUNKS_PER_RESPONSE,
  GPHOTO_SUBREQUEST_BUDGET,
} from '@/server/config'

const RESOLVE_TIMEOUT_MS = 15_000
const CHUNK_TIMEOUT_MS = 20_000
const MAX_REDIRECTS = 4
const MAX_RETRIES = 1
const CONTENT_RANGE_PATTERN = /^bytes\s+(\d+)-(\d+)\/(\d+)$/i

export class GphotoStreamError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'GphotoStreamError'
  }
}

export interface GphotoFileStreamOptions {
  chunkBytes?: number
  firstChunkBytes?: number
  chunkConcurrency?: number
  chunksPerResponse?: number
  subrequestBudget?: number
}

interface ResolvedOptions {
  chunkBytes: number
  firstChunkBytes: number
  chunkConcurrency: number
  chunksPerResponse: number
  subrequestBudget: number
}

interface FetchResult {
  response: Response
  controller: AbortController
  release: () => void
}

interface ChunkSpec {
  start: number
  end: number
  length: number
}

interface ChunkRange {
  start: number
  end: number
  total: number
}

type ChunkResult = { ok: true; data: Uint8Array } | { ok: false; error: unknown }

function resolveOptions(options: GphotoFileStreamOptions): ResolvedOptions {
  const chunkBytes = options.chunkBytes ?? GPHOTO_CHUNK_BYTES
  const resolved = {
    chunkBytes,
    firstChunkBytes: options.firstChunkBytes ?? Math.min(GPHOTO_FIRST_CHUNK_BYTES, chunkBytes),
    chunkConcurrency: options.chunkConcurrency ?? GPHOTO_CHUNK_CONCURRENCY,
    chunksPerResponse: options.chunksPerResponse ?? GPHOTO_FREE_CHUNKS_PER_RESPONSE,
    subrequestBudget: options.subrequestBudget ?? GPHOTO_SUBREQUEST_BUDGET,
  }
  if (
    !Number.isSafeInteger(resolved.chunkBytes) ||
    resolved.chunkBytes <= 0 ||
    !Number.isSafeInteger(resolved.firstChunkBytes) ||
    resolved.firstChunkBytes <= 0 ||
    resolved.firstChunkBytes > resolved.chunkBytes ||
    !Number.isSafeInteger(resolved.chunkConcurrency) ||
    resolved.chunkConcurrency <= 0 ||
    !Number.isSafeInteger(resolved.chunksPerResponse) ||
    resolved.chunksPerResponse <= 0 ||
    !Number.isSafeInteger(resolved.subrequestBudget) ||
    resolved.subrequestBudget <= 0
  ) {
    throw new Error('invalid gphoto stream options')
  }
  return resolved
}

function authData(): string {
  const data = (env as { GPHOTO_AUTH_DATA?: string }).GPHOTO_AUTH_DATA ?? process.env.GPHOTO_AUTH_DATA ?? ''
  if (!data) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  return data
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308
}

class SubrequestBudget {
  private used = 0

  constructor(private readonly limit: number) {}

  consume(): boolean {
    if (this.used >= this.limit) return false
    this.used += 1
    return true
  }
}

async function fetchWithBudget(
  url: URL,
  headers: Record<string, string>,
  signal: AbortSignal,
  timeoutMs: number,
  budget: SubrequestBudget,
): Promise<FetchResult> {
  if (!budget.consume()) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  const controller = new AbortController()
  const onAbort = () => controller.abort(signal.reason)
  if (signal.aborted) controller.abort(signal.reason)
  else signal.addEventListener('abort', onAbort, { once: true })
  const release = () => signal.removeEventListener('abort', onAbort)
  const timer = setTimeout(() => controller.abort(new Error('gphoto upstream timeout')), timeoutMs)
  try {
    const response = await fetch(url, {
      headers,
      redirect: 'manual',
      signal: controller.signal,
    })
    return { response, controller, release }
  } catch (error) {
    release()
    throw error
  } finally {
    clearTimeout(timer)
  }
}

async function discardFetch(result: FetchResult): Promise<void> {
  try {
    await result.response.body?.cancel()
  } catch {}
  result.controller.abort()
  result.release()
}

async function cancelChunk(handle: FetchResult, reason?: unknown): Promise<void> {
  handle.controller.abort(reason)
  try {
    await handle.response.body?.cancel(reason)
  } catch {}
  handle.release()
}

class GphotoUpstream {
  private readonly source: URL
  private readonly budget: SubrequestBudget
  private readonly auth: string | null
  private direct: URL | null = null
  private generation = 0
  private refreshed = false
  private resolving: Promise<URL> | null = null
  private refreshing: Promise<URL> | null = null

  constructor(source: URL, budget: SubrequestBudget) {
    this.source = source
    this.budget = budget
    this.auth = needsGphotoBearer(source.toString()) ? authData() : null
  }

  async resolve(signal: AbortSignal): Promise<{ url: URL; generation: number }> {
    if (this.direct) return { url: this.direct, generation: this.generation }
    const pending = this.resolving ?? this.trackResolution(signal, false)
    return { url: await pending, generation: this.generation }
  }

  async refresh(generation: number, signal: AbortSignal): Promise<{ url: URL; generation: number } | null> {
    if (this.direct && this.generation > generation) {
      return { url: this.direct, generation: this.generation }
    }
    if (!this.refreshed) {
      this.refreshed = true
      this.direct = null
      this.trackResolution(signal, true)
    }
    if (!this.refreshing) return null
    const url = await this.refreshing
    if (this.generation > generation) return { url, generation: this.generation }
    return null
  }

  async fetchChunk(start: number, end: number, signal: AbortSignal): Promise<FetchResult> {
    let state = await this.resolve(signal)
    let url = state.url
    let generation = state.generation
    let hops = 0
    let retries = 0
    let bearerRefreshed = false

    for (;;) {
      if (signal.aborted) throw new Error('gphoto stream aborted')
      const token = needsGphotoBearer(url.toString()) ? (await this.getToken(false, signal)).value : null
      const headers: Record<string, string> = { Accept: '*/*', Range: `bytes=${start}-${end}` }
      if (token) headers.Authorization = `Bearer ${token}`

      let fetched: FetchResult
      try {
        fetched = await fetchWithBudget(url, headers, signal, CHUNK_TIMEOUT_MS, this.budget)
      } catch (error) {
        if (signal.aborted || error instanceof GphotoStreamError) throw error
        if (retries < MAX_RETRIES) {
          retries += 1
          continue
        }
        throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
      }

      const status = fetched.response.status

      if (status === 401 && token && !bearerRefreshed) {
        bearerRefreshed = true
        await discardFetch(fetched)
        await this.getToken(true, signal)
        continue
      }

      if (isRedirect(status)) {
        const location = fetched.response.headers.get('location')
        await discardFetch(fetched)
        hops += 1
        if (!location || hops > MAX_REDIRECTS) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
        let next: URL
        try {
          next = new URL(location, url)
        } catch {
          throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
        }
        if (!isGphotoPlaybackUrl(next.toString())) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
        url = next
        this.adoptRedirect(url, generation)
        continue
      }

      if (status === 403 || status === 410) {
        await discardFetch(fetched)
        const next = await this.refresh(generation, signal)
        if (!next) throw new GphotoStreamError(403, 'gphoto stream expired')
        url = next.url
        generation = next.generation
        hops = 0
        bearerRefreshed = false
        continue
      }

      if (status === 416) {
        await discardFetch(fetched)
        throw new GphotoStreamError(416, 'Range not satisfiable')
      }

      if (status >= 500 && retries < MAX_RETRIES) {
        await discardFetch(fetched)
        retries += 1
        continue
      }

      if (status !== 200 && status !== 206) {
        await discardFetch(fetched)
        throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
      }

      return fetched
    }
  }

  private trackResolution(signal: AbortSignal, advanceGeneration: boolean): Promise<URL> {
    const pending = this.resolveSource(signal).then(url => {
      this.direct = url
      if (advanceGeneration) this.generation += 1
      return url
    })
    this.resolving = pending
    if (advanceGeneration) this.refreshing = pending
    void pending
      .finally(() => {
        if (this.resolving === pending) this.resolving = null
        if (this.refreshing === pending) this.refreshing = null
      })
      .catch(() => {})
    return pending
  }

  private async resolveSource(signal: AbortSignal): Promise<URL> {
    if (!needsGphotoBearer(this.source.toString())) return this.source
    let token = (await this.getToken(false, signal)).value
    for (let attempt = 0; attempt < 2; attempt++) {
      const headers: Record<string, string> = { Accept: '*/*' }
      if (token) headers.Authorization = `Bearer ${token}`
      let fetched: FetchResult
      try {
        fetched = await fetchWithBudget(this.source, headers, signal, RESOLVE_TIMEOUT_MS, this.budget)
      } catch (error) {
        if (signal.aborted || error instanceof GphotoStreamError) throw error
        throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
      }
      const status = fetched.response.status
      if (status === 401 && token && attempt === 0) {
        await discardFetch(fetched)
        token = (await this.getToken(true, signal)).value
        continue
      }
      if (isRedirect(status)) {
        const location = fetched.response.headers.get('location')
        await discardFetch(fetched)
        if (!location) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
        let next: URL
        try {
          next = new URL(location, this.source)
        } catch {
          throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
        }
        if (!isGphotoPlaybackUrl(next.toString())) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
        return next
      }
      await discardFetch(fetched)
      if (status === 403 || status === 410) throw new GphotoStreamError(403, 'gphoto stream expired')
      if (status < 200 || status >= 300) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
      return this.source
    }
    throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  }

  private adoptRedirect(url: URL, generation: number): void {
    if (this.generation !== generation) return
    if (!isGphotoPlaybackUrl(url.toString())) return
    this.direct = url
  }

  private async getToken(refresh: boolean, signal: AbortSignal): Promise<GphotoAccessToken> {
    if (!this.auth) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
    const fetchFn: typeof fetch = (input, init) => this.fetchAuth(signal, input, init)
    try {
      return refresh
        ? await refreshGphotoAccessToken(this.auth, { fetchFn })
        : await getGphotoAccessToken(this.auth, { fetchFn })
    } catch (error) {
      if (error instanceof GphotoStreamError) throw error
      throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
    }
  }

  private fetchAuth(signal: AbortSignal, input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    if (!this.budget.consume()) return Promise.reject(new GphotoStreamError(502, 'Failed to fetch gphoto stream'))
    return fetch(input, { ...init, signal })
  }
}

function parseContentRange(value: string | null): ChunkRange | null {
  if (!value) return null
  const match = CONTENT_RANGE_PATTERN.exec(value.trim())
  if (!match) return null
  const start = Number(match[1])
  const end = Number(match[2])
  const total = Number(match[3])
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || !Number.isSafeInteger(total)) return null
  if (start < 0 || end < start || total <= end) return null
  return { start, end, total }
}

function validateChunk(response: Response, spec: ChunkSpec, total: number): void {
  if (response.status !== 206) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  const range = parseContentRange(response.headers.get('content-range'))
  if (!range || range.start !== spec.start || range.end !== spec.end || range.total !== total) {
    throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  }
}

function buildPlan(
  response: Response,
  start: number,
  firstEnd: number,
  wantedEnd: number | null,
  options: ResolvedOptions,
): { specs: ChunkSpec[]; total: number; responseEnd: number } {
  if (response.status !== 206) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  const range = parseContentRange(response.headers.get('content-range'))
  if (!range || range.start !== start) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  const total = range.total
  if (start >= total) throw new GphotoStreamError(416, 'Range not satisfiable')
  const firstExpectedEnd = Math.min(firstEnd, total - 1)
  if (range.end !== firstExpectedEnd) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  const maxResponseEnd = start + options.chunkBytes * options.chunksPerResponse - 1
  const upperEnd = wantedEnd === null ? total - 1 : Math.min(wantedEnd, total - 1)
  const responseEnd = Math.min(upperEnd, maxResponseEnd)
  if (responseEnd < start) throw new GphotoStreamError(416, 'Range not satisfiable')
  const specs: ChunkSpec[] = []
  for (let offset = start; offset <= responseEnd; ) {
    const size = offset === start ? options.firstChunkBytes : options.chunkBytes
    const end = Math.min(offset + size - 1, responseEnd)
    specs.push({ start: offset, end, length: end - offset + 1 })
    offset = end + 1
  }
  if (specs.length === 0 || specs.length > options.chunksPerResponse + 1) {
    throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  }
  return { specs, total, responseEnd }
}

async function loadChunk(response: Response, spec: ChunkSpec, total: number): Promise<Uint8Array> {
  validateChunk(response, spec, total)
  let buffer: ArrayBuffer
  try {
    buffer = await response.arrayBuffer()
  } catch {
    throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  }
  if (buffer.byteLength !== spec.length) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  return new Uint8Array(buffer)
}

function gphotoContentType(response: Response): string {
  const type = response.headers.get('content-type')
  return type && /^video\//i.test(type) ? type : 'video/mp4'
}

export async function streamGphotoFile(
  request: Request,
  rawSourceUrl: string,
  optionsInput: GphotoFileStreamOptions = {},
): Promise<Response> {
  const options = resolveOptions(optionsInput)
  let source: URL
  try {
    source = new URL(rawSourceUrl)
  } catch {
    throw new GphotoStreamError(400, 'Invalid gphoto stream URL')
  }
  if (!isGphotoPlaybackUrl(source.toString())) throw new GphotoStreamError(400, 'Invalid gphoto stream URL')

  const rangeHeader = request.headers.get('range')
  const range = parseRange(rangeHeader ?? undefined)
  if (rangeHeader && !range) throw new GphotoStreamError(416, 'Range not satisfiable')
  const start = range?.start ?? 0
  const wantedEnd = range?.end ?? null
  if (!Number.isSafeInteger(start) || (wantedEnd !== null && !Number.isSafeInteger(wantedEnd))) {
    throw new GphotoStreamError(416, 'Range not satisfiable')
  }
  const firstEnd =
    wantedEnd === null
      ? start + options.firstChunkBytes - 1
      : Math.min(wantedEnd, start + options.firstChunkBytes - 1)
  if (!Number.isSafeInteger(firstEnd)) throw new GphotoStreamError(416, 'Range not satisfiable')

  const abort = new AbortController()
  const onRequestAbort = () => abort.abort(request.signal.reason)
  if (request.signal.aborted) abort.abort(request.signal.reason)
  else request.signal.addEventListener('abort', onRequestAbort, { once: true })
  const detachRequest = () => request.signal.removeEventListener('abort', onRequestAbort)

  const budget = new SubrequestBudget(options.subrequestBudget)
  const upstream = new GphotoUpstream(source, budget)
  let firstHandle: FetchResult | null = null
  try {
    firstHandle = await upstream.fetchChunk(start, firstEnd, abort.signal)
    const plan = buildPlan(firstHandle.response, start, firstEnd, wantedEnd, options)
    const contentType = gphotoContentType(firstHandle.response)
    const { specs, total, responseEnd } = plan

    const activeHandles = new Set<FetchResult>()
    const tasks: (Promise<ChunkResult> | undefined)[] = []
    let active = 0
    let nextChunk = 1
    let chunkIndex = 0
    let cancelled = false
    let failed = false

    const cleanup = () => detachRequest()
    const abortHandles = (reason?: unknown) => {
      abort.abort(reason)
      for (const handle of activeHandles) void cancelChunk(handle, reason)
      activeHandles.clear()
    }

    const watchLoad = (pending: Promise<FetchResult>, spec: ChunkSpec): Promise<ChunkResult> => {
      active += 1
      return pending
        .then(async handle => {
          if (cancelled || failed || abort.signal.aborted) {
            await cancelChunk(handle)
            throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
          }
          activeHandles.add(handle)
          try {
            return await loadChunk(handle.response, spec, total)
          } catch (error) {
            await cancelChunk(handle)
            throw error
          } finally {
            activeHandles.delete(handle)
            handle.release()
          }
        })
        .then(
          data => ({ ok: true as const, data }),
          error => ({ ok: false as const, error }),
        )
    }

    const scheduleMore = () => {
      while (nextChunk < specs.length && active < options.chunkConcurrency) {
        if (cancelled || failed) return
        const chunkNumber = nextChunk
        nextChunk += 1
        const spec = specs[chunkNumber]
        if (!spec) break
        tasks[chunkNumber] = watchLoad(upstream.fetchChunk(spec.start, spec.end, abort.signal), spec)
      }
    }

    const finishChunk = (controller: ReadableStreamDefaultController<Uint8Array>) => {
      chunkIndex += 1
      active -= 1
      if (chunkIndex >= specs.length) {
        cleanup()
        controller.close()
        return
      }
      scheduleMore()
    }

    const initialSpec = specs[0]
    if (!initialSpec) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
    const initialHandle = firstHandle
    firstHandle = null
    tasks[0] = watchLoad(Promise.resolve(initialHandle), initialSpec)
    scheduleMore()

    const stream = new ReadableStream<Uint8Array>(
      {
        async pull(controller) {
          if (cancelled) return
          if (failed) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
          try {
            if (chunkIndex >= specs.length) {
              cleanup()
              controller.close()
              return
            }
            const task = tasks[chunkIndex]
            if (!task) throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
            const result = await task
            tasks[chunkIndex] = undefined
            if (cancelled) return
            if (!result.ok) throw result.error
            controller.enqueue(result.data)
            finishChunk(controller)
          } catch (error) {
            if (cancelled) return
            failed = true
            cleanup()
            abortHandles(error)
            tasks.length = 0
            if (error instanceof GphotoStreamError) throw error
            throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
          }
        },
        async cancel(reason) {
          cancelled = true
          cleanup()
          abort.abort(reason)
          for (const handle of activeHandles) void cancelChunk(handle, reason)
          activeHandles.clear()
          tasks.length = 0
        },
      },
      { highWaterMark: 0 },
    )

    return new Response(stream, {
      status: 206,
      headers: {
        'Content-Type': contentType,
        'Content-Range': `bytes ${start}-${responseEnd}/${total}`,
        'Content-Length': String(responseEnd - start + 1),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    if (firstHandle) await cancelChunk(firstHandle)
    detachRequest()
    abort.abort()
    if (error instanceof GphotoStreamError) throw error
    throw new GphotoStreamError(502, 'Failed to fetch gphoto stream')
  }
}
