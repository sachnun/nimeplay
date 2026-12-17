import { Effect } from 'effect'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { EpisodeStream } from '@/shared/types/player'
import type { Http } from '@/server/net/http'

const prepare = vi.hoisted(() => vi.fn())

vi.mock('@/modules/media/prepare', () => ({
  prepareMirror: (dataContent: string) => prepare(dataContent),
}))

const { resolveStreamFromMirrors } = await import('@/modules/media/stream-resolve')

const mirrors = [
  { quality: '720p', sources: [{ name: 'a', dataContent: 'a' }] },
  { quality: '720p', sources: [{ name: 'b', dataContent: 'b' }] },
  { quality: '720p', sources: [{ name: 'c', dataContent: 'c' }] },
]

const failed = { playUrl: null, kind: null, ok: false }
const ready = { playUrl: '/media/stream/token.mp4', kind: 'file' as const, ok: true }

function run(effect: Effect.Effect<EpisodeStream | null, never, Http>): Promise<EpisodeStream | null> {
  return Effect.runPromise(effect as unknown as Effect.Effect<EpisodeStream | null>)
}

describe('resolveStreamFromMirrors', () => {
  afterEach(() => prepare.mockReset())

  test('returns the first playable mirror', async () => {
    prepare.mockReturnValueOnce(Effect.succeed(failed)).mockReturnValueOnce(Effect.succeed(ready))

    const result = await run(resolveStreamFromMirrors(mirrors, '720p'))

    expect(result).toEqual({ playUrl: '/media/stream/token.mp4', kind: 'file', quality: '720p' })
    expect(prepare).toHaveBeenCalledTimes(2)
  })

  test('stops after two failed mirrors so the caller can try another source', async () => {
    prepare.mockReturnValue(Effect.succeed(failed))

    const result = await run(resolveStreamFromMirrors(mirrors, '720p'))

    expect(result).toBeNull()
    expect(prepare).toHaveBeenCalledTimes(2)
  })
})
