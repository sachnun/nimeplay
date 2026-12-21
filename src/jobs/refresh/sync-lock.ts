import { Clock, Effect, HashMap, Option, Ref } from 'effect'
import { SYNC_STALE_MS } from '@/jobs/config'

const syncStartedAt = Ref.makeUnsafe(HashMap.empty<string, number>())

export function tryAcquireSync(name: string): Effect.Effect<boolean> {
  return Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis
    return yield* Ref.modify(syncStartedAt, map => {
      const previous = HashMap.get(map, name)
      if (Option.isSome(previous) && now - previous.value < SYNC_STALE_MS) return [false, map]
      return [true, HashMap.set(map, name, now)]
    })
  })
}

export function releaseSyncLock(name: string): Effect.Effect<void> {
  return Ref.update(syncStartedAt, map => HashMap.remove(map, name))
}
