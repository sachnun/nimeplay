import { describe, expect, test } from 'vitest'
import { decodeSourceRef, encodeSourceRef } from '@/modules/sources/ref'

describe('source refs', () => {
  test('round trips a value', async () => {
    const ref = await encodeSourceRef('otakudesu:https://otakudesu.example/episode/x')
    expect(await decodeSourceRef(ref)).toBe('otakudesu:https://otakudesu.example/episode/x')
  })

  test('rejects expired, tampered, and malformed refs', async () => {
    const now = Date.UTC(2024, 0, 1)
    const ref = await encodeSourceRef('otakudesu:payload', 60_000, now)
    const index = Math.floor(ref.length / 2)
    const flipped = `${ref.slice(0, index)}${ref[index] === 'A' ? 'B' : 'A'}${ref.slice(index + 1)}`
    expect(await decodeSourceRef(ref, now + 120_000)).toBeNull()
    expect(await decodeSourceRef(flipped)).toBeNull()
    expect(await decodeSourceRef('not-a-ref')).toBeNull()
  })
})
