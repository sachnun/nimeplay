import { createKeybindingsHandler, type KeybindingFilter, type KeybindingsMap } from 'tinykeys'
import { hasModifierKey, isSelectKey } from '@/shared/keyboard'
import { isInteractiveTarget } from '@/player/interaction'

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

const ignoreWhileTyping: KeybindingFilter = event => event.isComposing || isInteractiveTarget(event.target)

function createPlayerKeys(handlers: PlayerActionHandlers): KeybindingsMap {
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
  const handleBindings = createKeybindingsHandler(createPlayerKeys(handlers), { ignore: ignoreWhileTyping })
  return (event: KeyboardEvent) => {
    if (isSelectKey(event)) {
      if (event.repeat || ignoreWhileTyping(event) || hasModifierKey(event)) return
      event.preventDefault()
      handlers.togglePlay()
      return
    }
    handleBindings(event)
  }
}
