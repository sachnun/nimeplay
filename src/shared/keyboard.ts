const SELECT_KEY_CODES = new Set([13, 23])
const SELECT_KEY_NAMES = new Set(['Enter', 'NumpadEnter', 'Select', 'Accept'])
const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export function isSelectKey(event: KeyboardEvent): boolean {
  if (SELECT_KEY_NAMES.has(event.key)) return true
  if (event.code === 'Enter' || event.code === 'NumpadEnter') return true
  return SELECT_KEY_CODES.has(event.keyCode)
}

export function isNativeEnter(event: KeyboardEvent): boolean {
  return event.key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter'
}

export function hasModifierKey(event: KeyboardEvent): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return true
  if (typeof event.getModifierState !== 'function') return false
  return ['Alt', 'Control', 'Meta', 'Shift'].some(key => event.getModifierState(key))
}

export function isBackKey(event: KeyboardEvent): boolean {
  return event.key === 'Backspace' || event.code === 'Backspace' || event.keyCode === 8
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target) return false
  const element = target as Partial<HTMLElement>
  if (!element.tagName) return false
  if (element.isContentEditable) return true
  return TYPING_TAGS.has(element.tagName)
}

export function isBackShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.repeat || event.isComposing || hasModifierKey(event)) return false
  if (!isBackKey(event)) return false
  return !isTypingTarget(event.target)
}
