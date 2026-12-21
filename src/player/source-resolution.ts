import { delay } from '@/player/delay'
import { buildFallbackOrder } from '@/player/quality'
import { RECOVERY_COOLDOWN_MS } from '@/player/interaction'
import type { EpisodeStream } from '@/shared/types/player'
import { LOADING_PREPARE_PLAYER, LOADING_RESTART, LOADING_TRY_OTHER_SOURCE } from '@/player/loading-messages'
import { RESOLUTION_RETRIES, RESOLUTION_RETRY_DELAY_MS, RESOLUTION_ROUNDS } from '@/player/constants'

const OTHER_SOURCE_MESSAGE = LOADING_TRY_OTHER_SOURCE
const PREPARING_MESSAGE = LOADING_PREPARE_PLAYER
const RESTARTING_MESSAGE = LOADING_RESTART

export interface ResolutionHost {
  qualities(): string[]
  fetchStream(quality: string): Promise<EpisodeStream | null>
  fetchFallback?(quality: string): Promise<EpisodeStream | null>
  applyStream(stream: EpisodeStream | null): boolean
  showNative(): boolean
  videoCurrentTime(): number
  setLoadingMessage(message: string): void
  setResolving(resolving: boolean): void
  clearStream(): void
  emit(): void
}

export function fallbackCandidates(qualities: string[], startQuality: string): string[] {
  const rest = buildFallbackOrder(qualities, startQuality).filter(quality => quality !== startQuality)
  return [startQuality, ...rest]
}

export function recoveryAllowed(lastRecoveryAt: number, now: number, cooldownMs = RECOVERY_COOLDOWN_MS): boolean {
  return now - lastRecoveryAt >= cooldownMs
}

export class EpisodeSourceResolver {
  private session = 0
  private fallbackFn: (() => void) | null = null
  private fallbackRunning = false
  private retries = RESOLUTION_RETRIES
  private cachedStream: EpisodeStream | null = null
  private cachedQuality: string | null = null
  private lastRecoveryAt = 0

  constructor(private readonly host: ResolutionHost) {}

  invalidate(): void {
    this.session += 1
    this.fallbackFn = null
    this.fallbackRunning = false
  }

  resetCache(): void {
    this.cachedStream = null
    this.cachedQuality = null
  }

  canRecoverNow(): boolean {
    const now = Date.now()
    if (!recoveryAllowed(this.lastRecoveryAt, now)) return false
    this.lastRecoveryAt = now
    return true
  }

  triggerFallback(): void {
    if (this.host.videoCurrentTime() > 0) return
    this.cachedStream = null
    this.cachedQuality = null
    this.fallbackFn?.()
  }

  async play(startQuality: string): Promise<void> {
    const sessionId = this.start()
    const candidates = fallbackCandidates(this.host.qualities(), startQuality)
    let fallbackIdx = 1
    this.installFallbackHandler(
      candidates,
      sessionId,
      () => fallbackIdx,
      index => {
        fallbackIdx = index
      },
    )

    for (let round = 0; round < RESOLUTION_ROUNDS; round++) {
      if (round > 0) {
        this.host.setLoadingMessage(RESTARTING_MESSAGE)
        this.host.setResolving(true)
        this.host.emit()
        await delay(RESOLUTION_RETRY_DELAY_MS)
        if (!this.isCurrentSession(sessionId)) return
        fallbackIdx = 1
      }

      const result = await this.resolveInitialPlayback(startQuality, candidates, 1, sessionId)
      fallbackIdx = result.nextIndex
      if (!this.isCurrentSession(sessionId)) return
      if (this.host.showNative()) break
    }

    this.fallbackRunning = false
    this.host.setResolving(false)
    this.host.emit()
  }

  private isCurrentSession(sessionId: number): boolean {
    return sessionId === this.session
  }

  private async prepare(quality: string): Promise<EpisodeStream | null> {
    if (this.cachedStream && this.cachedQuality === quality) return this.cachedStream
    try {
      const stream = await this.host.fetchStream(quality)
      if (stream) {
        this.cachedStream = stream
        this.cachedQuality = quality
      }
      return stream
    } catch {
      return null
    }
  }

  private async tryQuality(quality: string, sessionId: number): Promise<boolean> {
    if (!this.isCurrentSession(sessionId)) return false
    const stream = await this.prepare(quality)
    if (!this.isCurrentSession(sessionId)) return false
    return this.host.applyStream(stream)
  }

  private async resolveCandidateAt(
    candidates: string[],
    index: number,
    sessionId: number,
  ): Promise<{ stop: boolean; nextIndex: number }> {
    if (!this.isCurrentSession(sessionId)) return { stop: true, nextIndex: index }
    this.host.setLoadingMessage(OTHER_SOURCE_MESSAGE)
    this.host.emit()
    const next = candidates[index]
    if (!next) return { stop: true, nextIndex: index + 1 }
    const resolved = await this.tryQuality(next, sessionId)
    return { stop: !this.isCurrentSession(sessionId) || resolved, nextIndex: index + 1 }
  }

  private async resolveCandidateList(
    candidates: string[],
    startIndex: number,
    sessionId: number,
  ): Promise<{ nextIndex: number }> {
    for (let index = startIndex; index < candidates.length; index++) {
      const result = await this.resolveCandidateAt(candidates, index, sessionId)
      if (result.stop) return { nextIndex: result.nextIndex }
    }
    return { nextIndex: candidates.length }
  }

  private start(): number {
    const sessionId = ++this.session
    this.fallbackRunning = false
    this.retries = RESOLUTION_RETRIES
    this.host.setLoadingMessage(PREPARING_MESSAGE)
    this.host.setResolving(true)
    this.host.clearStream()
    this.host.emit()
    return sessionId
  }

  private async resolveInitialPlayback(
    startQuality: string,
    candidates: string[],
    fallbackIdx: number,
    sessionId: number,
  ): Promise<{ nextIndex: number }> {
    const initialResolved = await this.tryQuality(startQuality, sessionId)
    if (!this.isCurrentSession(sessionId) || initialResolved) return { nextIndex: fallbackIdx }
    return this.resolveCandidateList(candidates, fallbackIdx, sessionId)
  }

  private async tryFallbackQuality(quality: string, sessionId: number): Promise<boolean> {
    if (!this.host.fetchFallback || !this.isCurrentSession(sessionId)) return false
    try {
      const stream = await this.host.fetchFallback(quality)
      if (!this.isCurrentSession(sessionId)) return false
      if (!stream) return false
      this.cachedStream = stream
      this.cachedQuality = quality
      return this.host.applyStream(stream)
    } catch {
      return false
    }
  }

  private async resolveFallbackList(candidates: string[], sessionId: number): Promise<boolean> {
    if (!this.host.fetchFallback) return false
    for (const quality of candidates) {
      if (!this.isCurrentSession(sessionId)) return false
      if (await this.tryFallbackQuality(quality, sessionId)) return true
    }
    return false
  }

  private installFallbackHandler(
    candidates: string[],
    sessionId: number,
    getFallbackIdx: () => number,
    setFallbackIdx: (index: number) => void,
  ): void {
    this.fallbackFn = () => {
      if (this.fallbackRunning || !this.isCurrentSession(sessionId)) return
      this.fallbackRunning = true
      void (async () => {
        try {
          this.host.setLoadingMessage(OTHER_SOURCE_MESSAGE)
          this.host.setResolving(true)
          this.host.clearStream()
          this.host.emit()

          if (await this.resolveFallbackList(candidates, sessionId)) {
            setFallbackIdx(candidates.length)
            if (!this.isCurrentSession(sessionId)) return
            this.host.setResolving(false)
            this.host.emit()
            return
          }
          if (!this.isCurrentSession(sessionId)) return

          const result = await this.resolveCandidateList(candidates, getFallbackIdx(), sessionId)
          setFallbackIdx(result.nextIndex)
          if (!this.isCurrentSession(sessionId)) return

          if (!this.host.showNative() && this.retries > 0) {
            this.retries -= 1
            this.host.setLoadingMessage(RESTARTING_MESSAGE)
            this.host.emit()
            await delay(RESOLUTION_RETRY_DELAY_MS)
            if (!this.isCurrentSession(sessionId)) return
            setFallbackIdx(0)
            this.fallbackRunning = false
            this.fallbackFn?.()
            return
          }

          this.host.setResolving(false)
          this.host.emit()
        } finally {
          if (this.isCurrentSession(sessionId)) this.fallbackRunning = false
        }
      })()
    }
  }
}
