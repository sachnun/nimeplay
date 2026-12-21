import { describe, expect, test } from 'vitest'
import {
  PLAYER_KEYBINDINGS,
  createPlayerKeyHandler,
  type PlayerAction,
  type PlayerActionHandlers,
} from '@/player/keyboard-controls'

interface KeyPress {
  code: string
  key?: string
  keyCode?: number
  target?: HTMLElement | null
  modifiers?: readonly string[]
  composing?: boolean
  repeat?: boolean
}

function keyPress(press: KeyPress): KeyboardEvent {
  const modifiers = new Set(press.modifiers ?? [])
  return {
    code: press.code,
    key: press.key ?? press.code,
    keyCode: press.keyCode ?? 0,
    target: press.target ?? null,
    isComposing: press.composing ?? false,
    repeat: press.repeat ?? false,
    preventDefault: () => {},
    getModifierState: (modifier: string) => modifiers.has(modifier),
  } as unknown as KeyboardEvent
}

function typingField(): HTMLElement {
  return { tagName: 'INPUT', isContentEditable: false, closest: () => null } as unknown as HTMLElement
}

function setup() {
  const calls: PlayerAction[] = []
  const actions = [...new Set(Object.values(PLAYER_KEYBINDINGS))] as PlayerAction[]
  const handlers = Object.fromEntries(
    actions.map(action => [action, () => calls.push(action)]),
  ) as unknown as PlayerActionHandlers
  return { calls, handler: createPlayerKeyHandler(handlers) }
}

describe('createPlayerKeyHandler', () => {
  test('maps every binding to its action', () => {
    for (const [binding, action] of Object.entries(PLAYER_KEYBINDINGS)) {
      const { calls, handler } = setup()
      handler(keyPress({ code: binding }))
      expect(calls).toEqual([action])
    }
  })

  test('matches by physical key so layouts still work', () => {
    const { calls, handler } = setup()
    handler(keyPress({ code: 'KeyF', key: 'а' }))
    expect(calls).toEqual(['toggleFullscreen'])
  })

  test('treats the space bar as play and pause', () => {
    const { calls, handler } = setup()
    handler(keyPress({ code: 'Space', key: ' ' }))
    expect(calls).toEqual(['togglePlay'])
  })

  test('ignores typing in form controls and contenteditable', () => {
    const { calls, handler } = setup()
    handler(keyPress({ code: 'KeyK', target: typingField() }))
    handler(keyPress({ code: 'KeyM', target: { tagName: 'DIV', isContentEditable: true } as unknown as HTMLElement }))
    handler(keyPress({ code: 'Space', composing: true }))
    expect(calls).toEqual([])
  })

  test('ignores shortcut combinations owned by the browser', () => {
    const { calls, handler } = setup()
    handler(keyPress({ code: 'KeyF', modifiers: ['Meta'] }))
    handler(keyPress({ code: 'KeyM', modifiers: ['Control'] }))
    handler(keyPress({ code: 'ArrowLeft', modifiers: ['Alt'] }))
    expect(calls).toEqual([])
  })

  test('ignores unbound keys', () => {
    const { calls, handler } = setup()
    handler(keyPress({ code: 'KeyQ' }))
    handler(keyPress({ code: 'Escape' }))
    expect(calls).toEqual([])
  })

  test('toggles play with enter and numpad enter', () => {
    for (const code of ['Enter', 'NumpadEnter']) {
      const { calls, handler } = setup()
      handler(keyPress({ code }))
      expect(calls).toEqual(['togglePlay'])
    }
  })

  test('toggles play with tv remote select keys', () => {
    const presses = [
      { code: '', key: 'Enter', keyCode: 13 },
      { code: '', key: 'Unidentified', keyCode: 13 },
      { code: '', key: 'Unidentified', keyCode: 23 },
      { code: '', key: 'Select' },
      { code: '', key: 'Accept' },
    ]
    for (const press of presses) {
      const { calls, handler } = setup()
      handler(keyPress(press))
      expect(calls).toEqual(['togglePlay'])
    }
  })

  test('ignores repeated and modified select keys', () => {
    const { calls, handler } = setup()
    handler(keyPress({ code: 'Enter', repeat: true }))
    handler(keyPress({ code: 'Enter', modifiers: ['Shift'] }))
    expect(calls).toEqual([])
  })

  test('lets focused controls handle select keys natively', () => {
    const { calls, handler } = setup()
    const button = { tagName: 'BUTTON', isContentEditable: false, closest: () => ({}) } as unknown as HTMLElement
    handler(keyPress({ code: 'Enter', target: button }))
    expect(calls).toEqual([])
  })
})
