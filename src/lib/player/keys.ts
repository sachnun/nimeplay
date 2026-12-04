import { createKeybindingsHandler, type KeybindingFilter, type KeybindingsMap } from 'tinykeys'
import { isInteractiveTarget } from './dom'

export type PlayerAction =
  | 'togglePlay'
  | 'seekBackward'
  | 'seekForward'
  | 'volumeUp'
  | 'volumeDown'
  | 'toggleMute'
  | 'toggleFullscreen'

export type PlayerActionHandlers = Record<PlayerAction, () => void>

export const PLAYER_KEYBINDINGS = {
  Space: 'togglePlay',
  KeyK: 'togglePlay',
  ArrowLeft: 'seekBackward',
  ArrowRight: 'seekForward',
  ArrowUp: 'volumeUp',
  ArrowDown: 'volumeDown',
  KeyM: 'toggleMute',
  KeyF: 'toggleFullscreen',
} as const satisfies Record<string, PlayerAction>

export const ignoreWhileTyping: KeybindingFilter = event => event.isComposing || isInteractiveTarget(event.target)

export function createPlayerKeys(handlers: PlayerActionHandlers): KeybindingsMap {
  return Object.fromEntries(
    Object.entries(PLAYER_KEYBINDINGS).map(([binding, action]) => [
      binding,
      (event: KeyboardEvent) => {
        event.preventDefault()
        handlers[action]()
      },
    ]),
  )
}

export function createPlayerKeyHandler(handlers: PlayerActionHandlers): (event: KeyboardEvent) => void {
  return createKeybindingsHandler(createPlayerKeys(handlers), { ignore: ignoreWhileTyping })
}
