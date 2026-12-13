import { describe, expect, test } from 'vitest'
import { NAVIGATION_KEYS, resolveDirection } from '@/shared/spatial-navigation'

describe('resolveDirection', () => {
  test('maps arrow keys to directions', () => {
    expect(resolveDirection('ArrowUp')).toBe('up')
    expect(resolveDirection('ArrowDown')).toBe('down')
    expect(resolveDirection('ArrowLeft')).toBe('left')
    expect(resolveDirection('ArrowRight')).toBe('right')
  })

  test('covers every navigation key', () => {
    expect(Object.keys(NAVIGATION_KEYS)).toEqual(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
  })

  test('ignores other keys', () => {
    expect(resolveDirection('Enter')).toBeNull()
    expect(resolveDirection('Escape')).toBeNull()
    expect(resolveDirection('a')).toBeNull()
  })
})
