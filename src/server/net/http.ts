import { Context, Effect, Layer } from 'effect'
import { proxyUrl } from '@/modules/media/proxy'
import { NetError, hostOf, runGuarded } from '@/server/net/rate'
import { SCRAPE_TIMEOUT_MS } from '@/server/config'
import { getSpoofHeaders } from '@/server/net/spoof'

export interface PlainResponse {
  status: number
  text: string
  headers: Record<string, string>
}

export interface PlainBinaryResponse {
  status: number
  contentType: string
  bytes: Uint8Array
}

export interface PlainProbeResponse {
  status: number
  contentType: string
}

export interface PlainOptions {
  headers?: Record<string, string>
  timeoutMs?: number
  proxy?: boolean
}

const DEFAULT_UA = 'okhttp/4.9.0'
const DEFAULT_TIMEOUT_MS = SCRAPE_TIMEOUT_MS
const CLOUDFLARE_CHALLENGE = /just a moment|attention required! \| cloudflare|cf-chl|challenge-platform/i

function isCloudflareChallenge(status: number, headers: Record<string, string>, body: string): boolean {
  if ((headers['cf-mitigated'] ?? '').toLowerCase().includes('challenge')) return true
  if (status !== 200 && status !== 403 && status !== 429 && status !== 503) return false
  return CLOUDFLARE_CHALLENGE.test(body)
}

function withProxyFallback<A>(
  options: PlainOptions | undefined,
  attempt: (proxy: boolean | undefined) => Effect.Effect<A, NetError>,
): Effect.Effect<A, NetError> {
  const primary = attempt(options?.proxy)
  if (options?.proxy) return primary
  return primary.pipe(
    Effect.catchTag('NetError', error => (error.retryable ? attempt(true) : Effect.fail(error))),
  )
}

function fetchVia(url: string, init: RequestInit, proxy?: boolean): Promise<Response> {
  return fetch(proxyUrl(url, proxy), init)
}

function mergeHeaders(base: Record<string, string>, extra?: Record<string, string>): Record<string, string> {
  const headers = new Headers(base)
  for (const [key, value] of Object.entries(extra ?? {})) headers.set(key, value)
  return Object.fromEntries(headers.entries())
}

function responseHeaders(response: Response): Record<string, string> {
  const out: Record<string, string> = {}
  response.headers.forEach((value, key) => {
    out[key.toLowerCase()] = value
  })
  return out
}

function readText(target: string, headers: Record<string, string>, signal: AbortSignal): Promise<PlainResponse> {
  return fetch(target, { headers, signal }).then(async response => ({
    status: response.status,
    text: await response.text(),
    headers: responseHeaders(response),
  }))
}

function readBinary(
  target: string,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<PlainBinaryResponse> {
  return fetch(target, { headers, signal }).then(async response => ({
    status: response.status,
    contentType: response.headers.get('content-type') ?? 'application/octet-stream',
    bytes: new Uint8Array(await response.arrayBuffer()),
  }))
}

function readProbe(target: string, headers: Record<string, string>, signal: AbortSignal): Promise<PlainProbeResponse> {
  return fetch(target, { headers, signal }).then(response => {
    const status = response.status
    const contentType = response.headers.get('content-type') ?? ''
    void response.body?.cancel().catch(() => {})
    return { status, contentType }
  })
}

function readBody(response: Response): Effect.Effect<string, NetError> {
  return Effect.tryPromise({
    try: () => response.text(),
    catch: error =>
      new NetError({
        host: hostOf(response.url),
        status: response.status,
        message: error instanceof Error ? error.message : String(error),
        retryAfterMs: 0,
      }),
  })
}

function decodeJson(response: Response, url: string): Effect.Effect<Record<string, unknown>, NetError> {
  return Effect.tryPromise({
    try: async () => (await response.json()) as Record<string, unknown>,
    catch: error =>
      new NetError({
        host: hostOf(url),
        status: response.status,
        message: error instanceof Error ? error.message : String(error),
        retryAfterMs: 0,
      }),
  })
}

interface HttpShape {
  readonly html: (url: string, timeoutMs?: number, options?: PlainOptions) => Effect.Effect<string, NetError>
  readonly form: (
    url: string,
    body: string,
    referer: string,
    options?: PlainOptions,
  ) => Effect.Effect<Record<string, unknown>, NetError>
  readonly formText: (
    url: string,
    body: string,
    referer: string,
    options?: PlainOptions,
  ) => Effect.Effect<string, NetError>
  readonly text: (url: string, options?: PlainOptions) => Effect.Effect<PlainResponse | null>
  readonly binary: (url: string, options?: PlainOptions) => Effect.Effect<PlainBinaryResponse | null>
  readonly probe: (url: string, options?: PlainOptions) => Effect.Effect<PlainProbeResponse | null>
}

export class Http extends Context.Service<Http, HttpShape>()('app/Http') {}

const httpShape: HttpShape = {
    html: (url, timeoutMs = SCRAPE_TIMEOUT_MS, options) =>
      withProxyFallback(options, proxy =>
        Effect.gen(function* () {
          const response = yield* runGuarded({
            url,
            task: signal => fetchVia(url, { headers: getSpoofHeaders(url, 'navigate'), signal }, proxy),
            timeoutMs,
            status: value => value.status,
            attempts: proxy ? undefined : 1,
          })
          if (!response.ok) {
            return yield* Effect.fail(
              new NetError({
                host: hostOf(url),
                status: response.status,
                message: `HTTP ${response.status}`,
                retryAfterMs: 0,
              }),
            )
          }
          const text = yield* readBody(response)
          if (isCloudflareChallenge(response.status, responseHeaders(response), text)) {
            return yield* Effect.fail(
              new NetError({
                host: hostOf(url),
                status: 403,
                message: 'Cloudflare challenge',
                retryAfterMs: 0,
              }),
            )
          }
          return text
        }),
      ),

    form: (url, body, referer, options) =>
      Effect.gen(function* () {
        const headers = getSpoofHeaders(referer, 'cors')
        headers['Content-Type'] = 'application/x-www-form-urlencoded'
        const response = yield* runGuarded({
          url,
          task: signal => fetchVia(url, { method: 'POST', headers, body, signal }, options?.proxy),
          timeoutMs: DEFAULT_TIMEOUT_MS,
          status: value => value.status,
        })
        if (!response.ok) {
          return yield* Effect.fail(
            new NetError({
              host: hostOf(url),
              status: response.status,
              message: `HTTP ${response.status}`,
              retryAfterMs: 0,
            }),
          )
        }
        return yield* decodeJson(response, url)
      }),

    formText: (url, body, referer, options) =>
      Effect.gen(function* () {
        const headers = getSpoofHeaders(referer, 'cors')
        headers['Content-Type'] = 'application/x-www-form-urlencoded'
        const response = yield* runGuarded({
          url,
          task: signal => fetchVia(url, { method: 'POST', headers, body, signal }, options?.proxy),
          timeoutMs: DEFAULT_TIMEOUT_MS,
          status: value => value.status,
        })
        if (!response.ok) {
          return yield* Effect.fail(
            new NetError({
              host: hostOf(url),
              status: response.status,
              message: `HTTP ${response.status}`,
              retryAfterMs: 0,
            }),
          )
        }
        return yield* readBody(response)
      }),

    text: (url, options = {}) => {
      const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
      const headers = mergeHeaders(
        { 'user-agent': DEFAULT_UA, accept: 'application/json, */*' },
        options.headers,
      )
      return withProxyFallback(options, proxy => {
        const target = proxyUrl(url, proxy)
        return runGuarded({
          url,
          task: signal => readText(target, headers, signal),
          timeoutMs,
          status: value => value.status,
          attempts: proxy ? undefined : 1,
        }).pipe(
          Effect.flatMap(value =>
            isCloudflareChallenge(value.status, value.headers, value.text)
              ? Effect.fail(
                  new NetError({
                    host: hostOf(url),
                    status: 403,
                    message: 'Cloudflare challenge',
                    retryAfterMs: 0,
                  }),
                )
              : Effect.succeed(value),
          ),
        )
      }).pipe(Effect.catchTag('NetError', () => Effect.succeed(null)))
    },

    binary: (url, options = {}) => {
      const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
      const target = proxyUrl(url, options.proxy)
      const headers = mergeHeaders(
        { 'user-agent': DEFAULT_UA, accept: 'image/avif,image/webp,image/*,*/*' },
        options.headers,
      )
      return runGuarded({
        url,
        task: signal => readBinary(target, headers, signal),
        timeoutMs,
        status: value => value.status,
      }).pipe(Effect.catchTag('NetError', () => Effect.succeed(null)))
    },

    probe: (url, options = {}) => {
      const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
      const target = proxyUrl(url, options.proxy)
      const headers = mergeHeaders({ 'user-agent': DEFAULT_UA, accept: '*/*' }, options.headers)
      return runGuarded({
        url,
        task: signal => readProbe(target, headers, signal),
        timeoutMs,
        status: value => value.status,
      }).pipe(Effect.catchTag('NetError', () => Effect.succeed(null)))
    },
}

export const HttpLive = Layer.succeed(Http, Http.of(httpShape))

export function fetchText(url: string, options: PlainOptions = {}): Promise<PlainResponse | null> {
  return Effect.runPromise(httpShape.text(url, options))
}

export function fetchBinary(url: string, options: PlainOptions = {}): Promise<PlainBinaryResponse | null> {
  return Effect.runPromise(httpShape.binary(url, options))
}

export function probeUrl(url: string, options: PlainOptions = {}): Promise<PlainProbeResponse | null> {
  return Effect.runPromise(httpShape.probe(url, options))
}
