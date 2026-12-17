import { beforeEach, describe, expect, test } from 'vitest'
import { forgetScroll, readScroll, writeScroll } from '@/hooks/scroll-memory'

describe('scroll memory', () => {
  beforeEach(() => {
    forgetScroll('detail:1')
  })

  test('returns no position for an unknown key', () => {
    expect(readScroll('detail:1')).toBeUndefined()
  })

  test('stores the latest position per key', () => {
    writeScroll('detail:1', 120)
    writeScroll('detail:1', 480)
    expect(readScroll('detail:1')).toBe(480)
  })

  test('drops a remembered position', () => {
    writeScroll('detail:1', 120)
    forgetScroll('detail:1')
    expect(readScroll('detail:1')).toBeUndefined()
  })
})
