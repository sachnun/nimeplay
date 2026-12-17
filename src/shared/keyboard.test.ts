import { describe, expect, test } from 'vitest'
import { hasModifierKey, isNativeEnter, isSelectKey } from '@/shared/keyboard'

function keyPress(event: {
  key?: string
  code?: string
  keyCode?: number
  modifiers?: readonly string[]
}): KeyboardEvent {
  const modifiers = new Set(event.modifiers ?? [])
  return {
    key: event.key ?? event.code ?? '',
    code: event.code ?? '',
    keyCode: event.keyCode ?? 0,
    altKey: modifiers.has('Alt'),
    ctrlKey: modifiers.has('Control'),
    metaKey: modifiers.has('Meta'),
    shiftKey: modifiers.has('Shift'),
    getModifierState: (modifier: string) => modifiers.has(modifier),
  } as unknown as KeyboardEvent
}

describe('isSelectKey', () => {
  test('recognizes standard and remote select keys', () => {
    expect(isSelectKey(keyPress({ key: 'Enter', code: 'Enter' }))).toBe(true)
    expect(isSelectKey(keyPress({ key: 'Enter', code: 'NumpadEnter' }))).toBe(true)
    expect(isSelectKey(keyPress({ key: 'Select' }))).toBe(true)
    expect(isSelectKey(keyPress({ key: 'Accept' }))).toBe(true)
    expect(isSelectKey(keyPress({ key: 'Unidentified', keyCode: 13 }))).toBe(true)
    expect(isSelectKey(keyPress({ key: 'Unidentified', keyCode: 23 }))).toBe(true)
  })

  test('ignores other keys', () => {
    expect(isSelectKey(keyPress({ key: 'ArrowUp', code: 'ArrowUp' }))).toBe(false)
    expect(isSelectKey(keyPress({ key: 'Escape', code: 'Escape' }))).toBe(false)
  })
})

describe('isNativeEnter', () => {
  test('distinguishes native enter from remote fallback keys', () => {
    expect(isNativeEnter(keyPress({ key: 'Enter', code: 'Enter' }))).toBe(true)
    expect(isNativeEnter(keyPress({ key: 'Select' }))).toBe(false)
    expect(isNativeEnter(keyPress({ key: 'Unidentified', keyCode: 23 }))).toBe(false)
  })
})

describe('hasModifierKey', () => {
  test('detects modifier flags and modifier state', () => {
    expect(hasModifierKey(keyPress({ key: 'Enter', modifiers: ['Alt'] }))).toBe(true)
    expect(hasModifierKey(keyPress({ key: 'Enter', modifiers: ['Shift'] }))).toBe(true)
    expect(hasModifierKey(keyPress({ key: 'Enter' }))).toBe(false)
  })
})
