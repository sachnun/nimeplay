import { describe, expect, test } from 'vitest'
import { encodeSourceRef } from '@/modules/sources/ref'
import { mirrorsArePlayable } from '@/modules/episodes/cache'

function mirror(dataContents: string[]) {
  return [{ quality: '720p', sources: dataContents.map((dataContent, index) => ({ name: `s${index}`, dataContent })) }]
}

describe('mirrorsArePlayable', () => {
  test('accepts a mirror whose tokens can be decoded', async () => {
    const token = await encodeSourceRef('otakudesu:payload', 60_000)
    expect(await mirrorsArePlayable(mirror([token]))).toBe(true)
  })

  test('accepts a mirror when only one token is still readable', async () => {
    const token = await encodeSourceRef('otakudesu:payload', 60_000)
    expect(await mirrorsArePlayable(mirror(['not-a-token', token]))).toBe(true)
  })

  test('rejects a mirror when every token is unreadable', async () => {
    expect(await mirrorsArePlayable(mirror(['not-a-token', 'also-bad']))).toBe(false)
  })

  test('rejects expired tokens', async () => {
    const token = await encodeSourceRef('otakudesu:payload', -1000)
    expect(await mirrorsArePlayable(mirror([token]))).toBe(false)
  })

  test('rejects empty mirrors', async () => {
    expect(await mirrorsArePlayable([])).toBe(false)
  })
})
