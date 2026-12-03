import { Duration, Effect, Layer, ManagedRuntime, Metric, PartitionedSemaphore, Schedule, Schema, Stream } from 'effect'
import { CircuitBreaker, RateLimiter } from 'effect/persistence'

export function isRetryableStatus(status: number): boolean {
  return status === 403 || status === 408 || status === 425 || status === 429 || status >= 500
}

export class NetError extends Schema.TaggedError<NetError>()('NetError', {
  host: Schema.String,
  status: Schema.NullOr(Schema.Number),
  message: Schema.String,
  retryAfterMs: Schema.Number,
}) {
  get retryable(): boolean {
    return this.status === null || isRetryableStatus(this.status)
  }
}

export interface NetStats {
  attempts: number
  failures: number
  retries: number
  trips: number
}

export interface GuardOptions<A> {
  readonly url: string
  readonly task: (signal: AbortSignal) => Promise<A>
  readonly timeoutMs: number
  readonly status: (value: A) => number | null
  readonly retryAfter?: (value: A, now: number) => number
  readonly attempts?: number
}

export interface NetGuardOptions {
  readonly perHost?: number
  readonly breakerThreshold?: number
  readonly breakerOpenMs?: number
  readonly retryAttempts?: number
  readonly retryBaseMs?: number
  readonly retryCapMs?: number
  readonly hostIntervalMs?: Record<string, number>
}

interface ResolvedOptions {
  perHost: number
  breakerThreshold: number
  breakerOpenMs: number
  retryAttempts: number
  retryBaseMs: number
  retryCapMs: number
  hostIntervalMs: Record<string, number>
}

const HOST_INTERVAL_MS: Record<string, number> = {
  'anilist.co': 700,
  'graphql.anilist.co': 700,
}

const attemptsMetric = Metric.counter('net_attempts_total', { incremental: true })
const failuresMetric = Metric.counter('net_failures_total', { incremental: true })
const tripsMetric = Metric.counter('net_circuit_trips_total', { incremental: true })
const retriesMetric = Metric.counter('net_retries_total', { incremental: true })

function positive(value: number | undefined, fallback: number): number {
  const resolved = Math.round(Number(value ?? fallback))
  return Number.isFinite(resolved) && resolved >= 1 ? resolved : fallback
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return 'invalid'
  }
}

export function retryAfterMs(value: unknown, now: number, capMs = 8000): number {
  if (!(value instanceof Response)) return 0
  const header = value.headers.get('retry-after')
  if (!header) return 0
  const seconds = Number(header)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, capMs)
  const at = Date.parse(header)
  return Number.isFinite(at) ? Math.min(Math.max(0, at - now), capMs) : 0
}

export class NetGuard {
  private readonly options: ResolvedOptions
  private readonly runtime: ManagedRuntime.ManagedRuntime<
    CircuitBreaker.CircuitBreaker | RateLimiter.RateLimiter,
    never
  >
  private readonly breaker: CircuitBreaker.CircuitBreaker
  private readonly rateLimiter: RateLimiter.RateLimiter
  private readonly limiter: PartitionedSemaphore.PartitionedSemaphore<string>
  private readonly retrySchedule: Schedule.Schedule<Duration.Duration, NetError>

  constructor(options: NetGuardOptions = {}) {
    this.options = {
      perHost: positive(options.perHost, 3),
      breakerThreshold: positive(options.breakerThreshold, 6),
      breakerOpenMs: positive(options.breakerOpenMs, 3 * 60 * 1000),
      retryAttempts: positive(options.retryAttempts, 3),
      retryBaseMs: positive(options.retryBaseMs, 400),
      retryCapMs: positive(options.retryCapMs, 8000),
      hostIntervalMs: options.hostIntervalMs ?? HOST_INTERVAL_MS,
    }
    const services = Layer.mergeAll(
      CircuitBreaker.layer({
        tripPolicy: CircuitBreaker.consecutive(this.options.breakerThreshold),
        openDuration: Duration.millis(this.options.breakerOpenMs),
      }).pipe(Layer.provide(CircuitBreaker.layerStoreMemory())),
      RateLimiter.layer.pipe(Layer.provide(RateLimiter.layerStoreMemory)),
    )
    this.runtime = ManagedRuntime.make(services)
    this.breaker = this.runtime.runSync(CircuitBreaker.CircuitBreaker)
    this.rateLimiter = this.runtime.runSync(RateLimiter.RateLimiter)
    this.limiter = PartitionedSemaphore.makeUnsafe({ permits: this.options.perHost })
    this.retrySchedule = Schedule.min([
      Schedule.exponential(Duration.millis(this.options.retryBaseMs)),
      Schedule.spaced(Duration.millis(this.options.retryCapMs)),
    ]).pipe(
      Schedule.setInputType<NetError>(),
      Schedule.while(({ input }) => input.retryable),
      Schedule.modifyDelay(({ duration, input }) => {
        const backoff = Duration.toMillis(duration) + Math.floor(Math.random() * 250)
        const hint = Math.min(input.retryAfterMs, this.options.retryCapMs)
        const delay = Math.min(hint > 0 ? hint : backoff, this.options.retryCapMs)
        return Effect.succeed(Duration.millis(delay))
      }),
      Schedule.tap(() => Metric.update(retriesMetric, 1)),
    )
    this.runtime.runFork(
      this.breaker.transitions.pipe(
        Stream.runForEach((transition) => (transition.to === 'Open' ? Metric.update(tripsMetric, 1) : Effect.void)),
      ),
    )
  }

  guard<A>({
    url,
    task,
    timeoutMs,
    status: statusOf,
    retryAfter,
    attempts,
  }: GuardOptions<A>): Effect.Effect<A, NetError> {
    const host = hostOf(url)
    const capMs = this.options.retryCapMs
    const paceHost = this.pace(host)
    const plannedAttempts = positive(attempts, this.options.retryAttempts)
    const schedule = this.retrySchedule.pipe(
      Schedule.upTo({ times: Math.max(0, plannedAttempts - 1) }),
      Schedule.tap(() => Metric.update(retriesMetric, 1)),
    )

    const attempt = Effect.gen(function* () {
      yield* paceHost
      yield* Metric.update(attemptsMetric, 1)
      const value = yield* Effect.tryPromise({
        try: (signal) => task(signal),
        catch: (error) =>
          error instanceof NetError
            ? error
            : new NetError({
                host,
                status: null,
                message: error instanceof Error ? error.message : String(error),
                retryAfterMs: 0,
              }),
      }).pipe(
        Effect.timeout(Duration.millis(timeoutMs)),
        Effect.catchTag('TimeoutError', () =>
          Effect.fail(new NetError({ host, status: null, message: `timeout after ${timeoutMs}ms`, retryAfterMs: 0 })),
        ),
      )
      const status = statusOf(value)
      if (status !== null && isRetryableStatus(status)) {
        const hint = retryAfter
          ? retryAfter(value, yield* Effect.clockWith((clock) => clock.currentTimeMillis))
          : retryAfterMs(value, yield* Effect.clockWith((clock) => clock.currentTimeMillis), capMs)
        return yield* Effect.fail(new NetError({ host, status, message: `HTTP ${status}`, retryAfterMs: hint }))
      }
      return value
    }).pipe(Effect.retry(schedule))

    return PartitionedSemaphore.withPermit(
      this.limiter,
      host,
    )(attempt).pipe(
      Effect.tapError((error) => (error.retryable ? Metric.update(failuresMetric, 1) : Effect.void)),
      this.breaker.execute({ key: host }),
      Effect.catchTag('CircuitBreakerError', (error) => Effect.fail(this.reject(host, error))),
    )
  }

  stats(): Effect.Effect<NetStats> {
    return Effect.all({
      attempts: Metric.value(attemptsMetric),
      failures: Metric.value(failuresMetric),
      retries: Metric.value(retriesMetric),
      trips: Metric.value(tripsMetric),
    }).pipe(
      Effect.map((values) => ({
        attempts: values.attempts.count,
        failures: values.failures.count,
        retries: values.retries.count,
        trips: values.trips.count,
      })),
    )
  }

  private reject(host: string, error: CircuitBreaker.CircuitBreakerError): NetError {
    const reason = error.reason
    if (reason instanceof CircuitBreaker.CircuitOpen) {
      return new NetError({
        host,
        status: null,
        message: `circuit open for ${host}`,
        retryAfterMs: Duration.toMillis(reason.retryAfter),
      })
    }
    if (reason instanceof CircuitBreaker.CircuitHalfOpen) {
      return new NetError({ host, status: null, message: `circuit half-open for ${host}`, retryAfterMs: 0 })
    }
    return new NetError({ host, status: null, message: reason.message, retryAfterMs: 0 })
  }

  private pace(host: string): Effect.Effect<void> {
    const intervalMs = this.options.hostIntervalMs[host] ?? 0
    if (intervalMs <= 0) return Effect.void
    return RateLimiter.sleep(this.rateLimiter, {
      algorithm: 'token-bucket',
      key: host,
      limit: 1,
      window: Duration.millis(intervalMs),
    }).pipe(
      Effect.asVoid,
      Effect.catchTag('RateLimiterError', () => Effect.void),
    )
  }
}

export const netGuard = new NetGuard({
  perHost: Number(process.env.FETCH_PER_HOST ?? 3),
  breakerThreshold: Number(process.env.FETCH_BREAKER_THRESHOLD ?? 6),
  retryAttempts: Number(process.env.FETCH_RETRY_ATTEMPTS ?? 3),
})

export function runGuarded<A>(options: GuardOptions<A>): Effect.Effect<A, NetError> {
  return netGuard.guard(options)
}

export function netStats(): Effect.Effect<NetStats> {
  return netGuard.stats()
}
