import { beforeEach, describe, expect, test } from 'vitest'
import { Effect } from 'effect'
import { TestClock } from 'effect/testing'
import { releaseSyncLock, tryAcquireSync } from './sync-lock'

describe('sync guard', () => {
  beforeEach(async () => {
    await Effect.runPromise(releaseSyncLock('test'))
  })

  test('acquires once and rejects a second acquire while held', async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        expect(yield* tryAcquireSync('test')).toBe(true)
        expect(yield* tryAcquireSync('test')).toBe(false)
        yield* releaseSyncLock('test')
        expect(yield* tryAcquireSync('test')).toBe(true)
      }),
    )
  })

  test('releases after the stale window elapses', async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        expect(yield* tryAcquireSync('test')).toBe(true)
        yield* TestClock.adjust('3 minutes')
        expect(yield* tryAcquireSync('test')).toBe(false)
        yield* TestClock.adjust('2 minutes')
        expect(yield* tryAcquireSync('test')).toBe(true)
      }).pipe(Effect.provide(TestClock.layer())),
    )
  })
})
