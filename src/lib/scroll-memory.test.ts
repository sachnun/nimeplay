import { beforeEach, describe, expect, test } from 'bun:test'
import { forgetScroll, readScroll, writeScroll } from './scroll-memory'

describe('scroll memory', () => {
  beforeEach(() => {
    forgetScroll('sheet:1')
  })

  test('returns no position for an unknown key', () => {
    expect(readScroll('sheet:1')).toBeUndefined()
  })

  test('stores the latest position per key', () => {
    writeScroll('sheet:1', 120)
    writeScroll('sheet:1', 480)
    expect(readScroll('sheet:1')).toBe(480)
  })

  test('drops a remembered position', () => {
    writeScroll('sheet:1', 120)
    forgetScroll('sheet:1')
    expect(readScroll('sheet:1')).toBeUndefined()
  })
})
