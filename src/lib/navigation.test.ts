import { describe, expect, test } from 'vitest'
import { isSheetPath, scrollOnNavigate } from './navigation'

describe('sheet navigation', () => {
  test('matches anime detail paths that render as a sheet', () => {
    expect(isSheetPath('/anime/62922')).toBe(true)
    expect(isSheetPath('/anime/62922/')).toBe(true)
    expect(isSheetPath('/anime/62922?ref=home')).toBe(true)
  })

  test('ignores player, list, and other paths', () => {
    expect(isSheetPath('/anime/62922/3')).toBe(false)
    expect(isSheetPath('/')).toBe(false)
    expect(isSheetPath('/action')).toBe(false)
    expect(isSheetPath('/history')).toBe(false)
  })

  test('keeps the page scroll only when a sheet opens', () => {
    expect(scrollOnNavigate('/anime/62922')).toBe(false)
    expect(scrollOnNavigate('/anime/62922/3')).toBe(true)
    expect(scrollOnNavigate('/action')).toBe(true)
  })
})
