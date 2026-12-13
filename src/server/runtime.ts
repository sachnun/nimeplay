import { Effect, Layer } from 'effect'
import type { Success } from 'effect/Layer'
import { AniList } from '@/modules/metadata/anilist'
import { LoggerLive } from '@/server/logger'
import { HttpLive } from '@/server/net/http'
import { NetStatsLive } from '@/server/net/stats'

export const AppLayer = Layer.mergeAll(AniList.live, NetStatsLive, LoggerLive, HttpLive)

type AppServices = Success<typeof AppLayer>

export function runApp<A, E>(effect: Effect.Effect<A, E, AppServices>): Promise<A> {
  return Effect.runPromise(Effect.provide(effect, AppLayer))
}
