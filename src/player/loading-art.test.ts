import { afterEach, describe, expect, test, vi } from 'vitest'
import { BOARD_COLS, BOARD_ROWS, LoadingBoard, type LoadingFrame } from '@/player/loading-art'

interface BoardInternals {
  grid: boolean[][]
  tick(): void
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('LoadingBoard', () => {
  test('emits placed cells on each tick and stops cleanly', () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const frames: LoadingFrame[] = []
    const board = new LoadingBoard(frame => frames.push(frame))

    board.start()
    board.start()
    vi.advanceTimersByTime(600)

    expect(frames).toHaveLength(1)
    const frame = frames[0]
    expect(frame?.cells.length).toBeGreaterThan(0)
    expect(frame?.cells.every(cell => cell.row < BOARD_ROWS && cell.col < BOARD_COLS)).toBe(true)

    board.stop()
    board.stop()
    vi.advanceTimersByTime(1200)
    expect(frames).toHaveLength(1)
  })

  test('resets the board after a fading transition when the second row fills', () => {
    vi.useFakeTimers()
    const frames: LoadingFrame[] = []
    const board = new LoadingBoard(frame => frames.push(frame))
    const internals = board as unknown as BoardInternals
    internals.grid[1] = Array(BOARD_COLS).fill(true)

    internals.tick()

    expect(frames.at(-1)).toMatchObject({ fading: true, cells: [] })
    vi.advanceTimersByTime(500)
    expect(frames.at(-1)).toMatchObject({ fading: false, cells: [] })
  })

  test('stop cancels pending reset transitions', () => {
    vi.useFakeTimers()
    const frames: LoadingFrame[] = []
    const board = new LoadingBoard(frame => frames.push(frame))
    const internals = board as unknown as BoardInternals
    internals.grid[1] = Array(BOARD_COLS).fill(true)

    internals.tick()
    const count = frames.length
    board.stop()
    vi.advanceTimersByTime(1000)

    expect(frames).toHaveLength(count)
  })
})
