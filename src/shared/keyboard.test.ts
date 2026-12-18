import { describe, expect, test } from 'vitest'
import { hasModifierKey, isBackKey, isBackShortcut, isNativeEnter, isSelectKey } from '@/shared/keyboard'

function keyPress(event: {
  key?: string
  code?: string
  keyCode?: number
  modifiers?: readonly string[]
  target?: EventTarget | null
  prevented?: boolean
  composing?: boolean
  repeat?: boolean
}): KeyboardEvent {
  const modifiers = new Set(event.modifiers ?? [])
  return {
    key: event.key ?? event.code ?? '',
    code: event.code ?? '',
    keyCode: event.keyCode ?? 0,
    target: event.target ?? null,
    defaultPrevented: event.prevented ?? false,
    isComposing: event.composing ?? false,
    repeat: event.repeat ?? false,
    altKey: modifiers.has('Alt'),
    ctrlKey: modifiers.has('Control'),
    metaKey: modifiers.has('Meta'),
    shiftKey: modifiers.has('Shift'),
    getModifierState: (modifier: string) => modifiers.has(modifier),
  } as unknown as KeyboardEvent
}

function element(tagName: string, isContentEditable = false): EventTarget {
  return { tagName, isContentEditable } as unknown as EventTarget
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

describe('isBackKey', () => {
  test('recognizes backspace keys', () => {
    expect(isBackKey(keyPress({ key: 'Backspace', code: 'Backspace' }))).toBe(true)
    expect(isBackKey(keyPress({ key: 'Unidentified', keyCode: 8 }))).toBe(true)
  })

  test('ignores other keys', () => {
    expect(isBackKey(keyPress({ key: 'Delete', code: 'Delete' }))).toBe(false)
    expect(isBackKey(keyPress({ key: 'Escape', code: 'Escape' }))).toBe(false)
  })
})

describe('isBackShortcut', () => {
  test('handles plain backspace outside typing targets', () => {
    expect(isBackShortcut(keyPress({ key: 'Backspace', code: 'Backspace' }))).toBe(true)
    expect(isBackShortcut(keyPress({ key: 'Backspace', target: element('BUTTON') }))).toBe(true)
  })

  test('ignores backspace while typing', () => {
    expect(isBackShortcut(keyPress({ key: 'Backspace', target: element('INPUT') }))).toBe(false)
    expect(isBackShortcut(keyPress({ key: 'Backspace', target: element('TEXTAREA') }))).toBe(false)
    expect(isBackShortcut(keyPress({ key: 'Backspace', target: element('SELECT') }))).toBe(false)
    expect(isBackShortcut(keyPress({ key: 'Backspace', target: element('DIV', true) }))).toBe(false)
  })

  test('ignores modified, repeated, composing, and prevented backspace', () => {
    expect(isBackShortcut(keyPress({ key: 'Backspace', modifiers: ['Control'] }))).toBe(false)
    expect(isBackShortcut(keyPress({ key: 'Backspace', modifiers: ['Alt'] }))).toBe(false)
    expect(isBackShortcut(keyPress({ key: 'Backspace', repeat: true }))).toBe(false)
    expect(isBackShortcut(keyPress({ key: 'Backspace', composing: true }))).toBe(false)
    expect(isBackShortcut(keyPress({ key: 'Backspace', prevented: true }))).toBe(false)
  })
})
