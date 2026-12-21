export interface LoadingCell {
  id: number
  row: number
  col: number
}

export interface LoadingFrame {
  cells: LoadingCell[]
  clearRows: ReadonlySet<number>
  fading: boolean
}

type Block = [number, number]
type Shape = Block[]

const PIECES: Shape[][] = [
  [
    [[0, 0], [0, 1], [0, 2], [0, 3]],
    [[0, 0], [1, 0], [2, 0], [3, 0]],
  ],
  [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  [
    [[0, 0], [0, 1], [0, 2], [1, 1]],
    [[0, 0], [1, 0], [1, 1], [2, 0]],
    [[0, 1], [1, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 0], [1, 1], [2, 1]],
  ],
  [
    [[0, 1], [0, 2], [1, 0], [1, 1]],
    [[0, 0], [1, 0], [1, 1], [2, 1]],
  ],
  [
    [[0, 0], [0, 1], [1, 1], [1, 2]],
    [[0, 1], [1, 0], [1, 1], [2, 0]],
  ],
  [
    [[0, 0], [1, 0], [2, 0], [2, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 0]],
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 2], [1, 0], [1, 1], [1, 2]],
  ],
  [
    [[0, 1], [1, 1], [2, 0], [2, 1]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
    [[0, 0], [0, 1], [1, 0], [2, 0]],
    [[0, 0], [0, 1], [0, 2], [1, 2]],
  ],
]

export const BOARD_COLS = 6
export const BOARD_ROWS = 10
export const CELL_PX = 12
export const CELL_GAP_PX = 2
export const CELL_STEP_PX = CELL_PX + CELL_GAP_PX

interface Move {
  shape: Shape
  col: number
  land: number
  score: number
}

export class LoadingBoard {
  private grid: boolean[][] = LoadingBoard.emptyGrid()
  private cells: LoadingCell[] = []
  private clearRows = new Set<number>()
  private fading = false
  private busy = false
  private nextId = 0
  private interval: ReturnType<typeof setInterval> | null = null
  private timeouts = new Set<ReturnType<typeof setTimeout>>()

  constructor(private readonly onFrame: (frame: LoadingFrame) => void) {}

  private static emptyGrid(): boolean[][] {
    return Array.from({ length: BOARD_ROWS }, () => Array<boolean>(BOARD_COLS).fill(false))
  }

  start(): void {
    if (this.interval) return
    this.interval = setInterval(() => this.tick(), 600)
  }

  stop(): void {
    if (this.interval) clearInterval(this.interval)
    this.interval = null
    for (const timeout of this.timeouts) clearTimeout(timeout)
    this.timeouts.clear()
  }

  private schedule(fn: () => void, ms: number): void {
    const timeout = setTimeout(() => {
      this.timeouts.delete(timeout)
      fn()
    }, ms)
    this.timeouts.add(timeout)
  }

  private emit(): void {
    this.onFrame({ cells: this.cells, clearRows: new Set(this.clearRows), fading: this.fading })
  }

  private isInsideBoard(row: number, col: number): boolean {
    return row < BOARD_ROWS && col >= 0 && col < BOARD_COLS
  }

  private isCellFree(row: number, col: number): boolean {
    return this.isInsideBoard(row, col) && !this.grid[row]?.[col]
  }

  private canPlace(shape: Shape, row: number, col: number): boolean {
    return shape.every(([dr, dc]) => this.isCellFree(row + dr, col + dc))
  }

  private findLanding(shape: Shape, col: number): number {
    let land = -1
    for (let row = 0; row < BOARD_ROWS; row++) {
      if (this.canPlace(shape, row, col)) land = row
      else break
    }
    return land
  }

  private columnHeight(sim: boolean[][], col: number): number {
    const firstFilled = sim.findIndex(row => row[col])
    return firstFilled === -1 ? 0 : BOARD_ROWS - firstFilled
  }

  private countColumnHoles(sim: boolean[][], col: number): number {
    let holes = 0
    let found = false
    for (const row of sim) {
      if (row[col]) found = true
      else if (found) holes++
    }
    return holes
  }

  private bumpiness(heights: number[]): number {
    return heights.slice(0, -1).reduce((total, height, index) => total + Math.abs(height - (heights[index + 1] ?? 0)), 0)
  }

  private evaluate(sim: boolean[][]): number {
    const heights = Array.from({ length: BOARD_COLS }, (_, col) => this.columnHeight(sim, col))
    const lines = sim.filter(row => row.every(Boolean)).length
    let holes = 0
    for (let col = 0; col < BOARD_COLS; col++) holes += this.countColumnHoles(sim, col)
    return 8 * lines - 5 * holes - 2 * this.bumpiness(heights) - 0.3 * heights.reduce((a, b) => a + b, 0)
  }

  private columnsFor(shape: Shape): number[] {
    const maxDc = Math.max(...shape.map(([, dc]) => dc))
    return Array.from({ length: BOARD_COLS - maxDc }, (_, col) => col)
  }

  private simulateMove(shape: Shape, col: number, land: number): boolean[][] {
    const sim = this.grid.map(row => [...row])
    for (const [dr, dc] of shape) {
      const row = sim[land + dr]
      if (row) row[col + dc] = true
    }
    return sim
  }

  private moveForColumn(shape: Shape, col: number): Move | null {
    const land = this.findLanding(shape, col)
    if (land < 0) return null
    return { shape, col, land, score: this.evaluate(this.simulateMove(shape, col, land)) }
  }

  private pickBest(piece: Shape[]): Move | null {
    let best: Move | null = null
    for (const shape of piece) {
      for (const col of this.columnsFor(shape)) {
        const move = this.moveForColumn(shape, col)
        if (move && (!best || move.score > best.score)) best = move
      }
    }
    return best
  }

  private placeMove(move: Move): void {
    const added: LoadingCell[] = []
    for (const [dr, dc] of move.shape) {
      const row = this.grid[move.land + dr]
      if (!row) continue
      row[move.col + dc] = true
      added.push({ id: ++this.nextId, row: move.land + dr, col: move.col + dc })
    }
    this.cells = [...this.cells, ...added]
    this.emit()
  }

  private fullRows(): number[] {
    return this.grid.flatMap((row, index) => (row.every(Boolean) ? [index] : []))
  }

  private collapseRows(full: number[]): void {
    const kept = this.grid.filter((_, index) => !full.includes(index)).map(row => [...row])
    while (kept.length < BOARD_ROWS) kept.unshift(Array(BOARD_COLS).fill(false))
    this.grid = kept
    this.cells = this.cells
      .filter(cell => !full.includes(cell.row))
      .map(cell => ({ ...cell, row: cell.row + full.filter(row => row > cell.row).length }))
    this.clearRows = new Set()
    this.busy = false
    this.emit()
  }

  private resetBoard(): void {
    this.busy = true
    this.fading = true
    this.emit()
    this.schedule(() => {
      this.grid = LoadingBoard.emptyGrid()
      this.cells = []
      this.clearRows = new Set()
      this.fading = false
      this.busy = false
      this.emit()
    }, 500)
  }

  private clearFullRows(full: number[]): void {
    this.busy = true
    this.schedule(() => {
      this.clearRows = new Set(full)
      this.emit()
      this.schedule(() => this.collapseRows(full), 350)
    }, 50)
  }

  private tick(): void {
    if (this.busy) return
    if (this.grid[1]?.some(Boolean)) return this.resetBoard()
    const piece = PIECES[Math.floor(Math.random() * PIECES.length)]
    const move = piece ? this.pickBest(piece) : null
    if (!move) return
    this.placeMove(move)
    const full = this.fullRows()
    if (full.length > 0) this.clearFullRows(full)
  }
}
