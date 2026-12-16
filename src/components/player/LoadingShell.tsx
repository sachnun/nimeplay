'use client'

import { ChevronLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { animePath, canGoBack } from '@/shared/navigation'

interface LoadingShellProps {
  className?: string
  message?: string
  title?: string | null
  malId?: number | null
  controlsSkeleton?: boolean
  header?: boolean
}

type Block = [number, number]
type Shape = Block[]
type CellData = { id: number; row: number; col: number }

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

const COLS = 6
const ROWS = 10
const CELL = 12
const GAP = 2
const STEP = CELL + GAP

export function LoadingShell({
  className = 'fixed inset-0 bg-black z-50',
  message = 'Memuat...',
  title = null,
  malId = null,
  controlsSkeleton = true,
  header = true,
}: LoadingShellProps) {
  const router = useRouter()
  const [cells, setCells] = useState<CellData[]>([])
  const [clearRows, setClearRows] = useState<Set<number>>(new Set())
  const [fading, setFading] = useState(false)

  function goBack() {
    if (canGoBack()) {
      router.back()
      return
    }
    if (malId) router.replace(animePath(malId))
    else router.replace('/')
  }

  useEffect(() => {
    let grid: boolean[][] = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false))
    let id = 0
    let busy = false
    const timeouts = new Set<ReturnType<typeof setTimeout>>()

    const schedule = (fn: () => void, ms: number) => {
      const tid = setTimeout(() => {
        timeouts.delete(tid)
        fn()
      }, ms)
      timeouts.add(tid)
    }

    const isInsideBoard = (row: number, col: number) => row < ROWS && col >= 0 && col < COLS
    const isCellFree = (row: number, col: number) => isInsideBoard(row, col) && !grid[row]?.[col]
    const canPlace = (shape: Shape, row: number, col: number) =>
      shape.every(([dr, dc]) => isCellFree(row + dr, col + dc))

    const findLanding = (shape: Shape, col: number) => {
      let land = -1
      for (let row = 0; row < ROWS; row++) {
        if (canPlace(shape, row, col)) land = row
        else break
      }
      return land
    }

    const columnHeight = (sim: boolean[][], col: number) => {
      const firstFilled = sim.findIndex(row => row[col])
      return firstFilled === -1 ? 0 : ROWS - firstFilled
    }

    const countColumnHoles = (sim: boolean[][], col: number) => {
      let holes = 0
      let found = false
      for (const row of sim) {
        if (row[col]) found = true
        else if (found) holes++
      }
      return holes
    }

    const bumpiness = (heights: number[]) =>
      heights.slice(0, -1).reduce((total, height, index) => total + Math.abs(height - (heights[index + 1] ?? 0)), 0)

    const evaluate = (sim: boolean[][]) => {
      const heights = Array.from({ length: COLS }, (_, col) => columnHeight(sim, col))
      const lines = sim.filter(row => row.every(Boolean)).length
      let holes = 0
      for (let col = 0; col < COLS; col++) holes += countColumnHoles(sim, col)
      return 8 * lines - 5 * holes - 2 * bumpiness(heights) - 0.3 * heights.reduce((a, b) => a + b, 0)
    }

    const columnsFor = (shape: Shape) => {
      const maxDc = Math.max(...shape.map(([, dc]) => dc))
      return Array.from({ length: COLS - maxDc }, (_, col) => col)
    }

    const simulateMove = (shape: Shape, col: number, land: number) => {
      const sim = grid.map(row => [...row])
      for (const [dr, dc] of shape) {
        const row = sim[land + dr]
        if (row) row[col + dc] = true
      }
      return sim
    }

    const moveForColumn = (shape: Shape, col: number) => {
      const land = findLanding(shape, col)
      if (land < 0) return null
      return { shape, col, land, score: evaluate(simulateMove(shape, col, land)) }
    }

    const validMoves = (piece: Shape[]) =>
      piece.flatMap(shape => columnsFor(shape).map(col => moveForColumn(shape, col)).filter(Boolean))

    const pickBest = (piece: Shape[]) => {
      const best = (validMoves(piece) as NonNullable<ReturnType<typeof moveForColumn>>[]).reduce<
        NonNullable<ReturnType<typeof moveForColumn>> | null
      >((current, move) => (!current || move.score > current.score ? move : current), null)
      return best
    }

    const placeMove = (move: NonNullable<ReturnType<typeof moveForColumn>>) => {
      const added: CellData[] = []
      for (const [dr, dc] of move.shape) {
        const row = grid[move.land + dr]
        if (!row) continue
        row[move.col + dc] = true
        added.push({ id: ++id, row: move.land + dr, col: move.col + dc })
      }
      setCells(current => [...current, ...added])
    }

    const getFullRows = () => grid.map((row, index) => (row.every(Boolean) ? index : -1)).filter(row => row !== -1)

    const collapseRows = (full: number[]) => {
      const kept = grid.filter((_, index) => !full.includes(index)).map(row => [...row])
      while (kept.length < ROWS) kept.unshift(Array(COLS).fill(false))
      grid = kept
      setCells(current =>
        current
          .filter(cell => !full.includes(cell.row))
          .map(cell => ({ ...cell, row: cell.row + full.filter(row => row > cell.row).length })),
      )
      setClearRows(new Set())
      busy = false
    }

    const resetBoard = () => {
      busy = true
      setFading(true)
      schedule(() => {
        grid = Array.from({ length: ROWS }, () => Array(COLS).fill(false))
        setCells([])
        setFading(false)
        busy = false
      }, 500)
    }

    const clearFullRows = (full: number[]) => {
      busy = true
      schedule(() => {
        setClearRows(new Set(full))
        schedule(() => collapseRows(full), 350)
      }, 50)
    }

    const tick = () => {
      if (busy) return
      if (grid[1]?.some(Boolean)) return resetBoard()
      const piece = PIECES[Math.floor(Math.random() * PIECES.length)]
      const move = piece ? pickBest(piece) : null
      if (!move) return
      placeMove(move)
      const full = getFullRows()
      if (full.length > 0) clearFullRows(full)
    }

    const interval = setInterval(tick, 600)
    return () => {
      clearInterval(interval)
      for (const timeout of timeouts) clearTimeout(timeout)
    }
  }, [])

  return (
    <div className={className}>
      {header ? (
        <div className="absolute top-0 left-0 right-0 z-20 px-4 md:px-8 pt-4 pb-12 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
          <div className="flex items-center gap-3 min-w-0">
            {malId ? (
              <button
                type="button"
                className="gloss w-9 h-9 player-btn shrink-0 rounded-full bg-white/15 hover:bg-white/25"
                aria-label="Kembali"
                onClick={goBack}
              >
                <ChevronLeft className="w-5 h-5 text-white" />
              </button>
            ) : (
              <div className="w-9 h-9 rounded-full bg-white/15 animate-pulse" />
            )}
            {title ? (
              <h1 className="min-w-0 flex-1 text-sm md:text-base font-semibold tracking-[-0.006em] text-white/90 truncate">{title}</h1>
            ) : (
              <div className="h-4 w-48 bg-white/10 rounded animate-pulse" />
            )}
          </div>
        </div>
      ) : null}

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center">
        <div
          className="relative transition-opacity duration-400"
          style={{
            width: `${COLS * STEP - GAP}px`,
            height: `${ROWS * STEP - GAP}px`,
            opacity: fading ? 0 : 1,
          }}
        >
          {cells.map(cell => (
            <div
              key={cell.id}
              className="absolute rounded-[2px] transition-[top,background-color] duration-200 ease-in animate-[tetrisCellDrop_0.3s_ease-out_backwards]"
              style={
                {
                  left: `${cell.col * STEP}px`,
                  top: `${cell.row * STEP}px`,
                  width: `${CELL}px`,
                  height: `${CELL}px`,
                  backgroundColor: clearRows.has(cell.row) ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0.7)',
                  '--fall': `${(cell.row + 1) * STEP}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
        <span className="text-xs text-white/40 font-medium tracking-[0.08em]">{message}</span>
      </div>

      {controlsSkeleton ? (
        <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/90 via-black/50 to-transparent">
          <div className="px-4 md:px-8 pb-4 pt-20">
            <div className="h-1 w-full rounded-full bg-white/15 mb-3" />
            <div className="flex items-center gap-1 md:gap-2">
              <div className="w-9 h-9 skeleton" />
              <div className="w-8 h-8 skeleton" />
              <div className="w-8 h-8 skeleton" />
              <div className="h-3 w-24 bg-white/10 rounded animate-pulse" />
              <div className="flex-1" />
              <div className="hidden md:block h-7 w-14 bg-white/10 rounded-lg animate-pulse" />
              <div className="hidden md:block h-7 w-10 bg-white/10 rounded-lg animate-pulse" />
              <div className="hidden md:flex w-9 h-9 skeleton" />
              <div className="w-9 h-9 skeleton" />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
