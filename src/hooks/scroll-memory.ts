const positions = new Map<string, number>()

export function readScroll(key: string): number | undefined {
  return positions.get(key)
}

export function writeScroll(key: string, top: number): void {
  positions.set(key, top)
}

export function forgetScroll(key: string): void {
  positions.delete(key)
}
