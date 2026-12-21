'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PlayerControlsSkeleton, PlayerHeaderSkeleton } from '@/components/player/PlayerSkeleton'
import {
  BOARD_COLS,
  BOARD_ROWS,
  CELL_GAP_PX,
  CELL_PX,
  CELL_STEP_PX,
  LoadingBoard,
  type LoadingCell,
} from '@/player/loading-art'

interface LoadingShellProps {
  className?: string
  message?: string
  title?: string | null
  malId?: number | null
  controlsSkeleton?: boolean
  header?: boolean
}

export function LoadingShell({
  className = 'fixed inset-0 bg-black z-50',
  message = 'Memuat...',
  title = null,
  malId = null,
  controlsSkeleton = true,
  header = true,
}: LoadingShellProps) {
  const router = useRouter()
  const [cells, setCells] = useState<LoadingCell[]>([])
  const [clearRows, setClearRows] = useState<Set<number>>(new Set())
  const [fading, setFading] = useState(false)

  useEffect(() => {
    const board = new LoadingBoard(frame => {
      setCells(frame.cells)
      setClearRows(new Set(frame.clearRows))
      setFading(frame.fading)
    })
    board.start()
    return () => board.stop()
  }, [])

  return (
    <div className={className}>
      {header ? (
        <PlayerHeaderSkeleton title={title} malId={malId} showBack={malId != null} onBack={() => router.back()} />
      ) : null}

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 text-center">
        <div
          className="relative transition-opacity duration-400"
          style={{
            width: `${BOARD_COLS * CELL_STEP_PX - CELL_GAP_PX}px`,
            height: `${BOARD_ROWS * CELL_STEP_PX - CELL_GAP_PX}px`,
            opacity: fading ? 0 : 1,
          }}
        >
          {cells.map(cell => (
            <div
              key={cell.id}
              className="absolute rounded-[2px] transition-[transform,background-color] duration-200 ease-in animate-[tetrisCellDrop_0.3s_ease-out_backwards]"
              style={
                {
                  left: `${cell.col * CELL_STEP_PX}px`,
                  top: 0,
                  width: `${CELL_PX}px`,
                  height: `${CELL_PX}px`,
                  backgroundColor: clearRows.has(cell.row) ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0.7)',
                  transform: 'translateY(var(--row-y))',
                  '--row-y': `${cell.row * CELL_STEP_PX}px`,
                  '--fall': `${(cell.row + 1) * CELL_STEP_PX}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
        <span className="text-xs text-white/40 font-medium tracking-[0.08em]">{message}</span>
      </div>

      {controlsSkeleton ? <PlayerControlsSkeleton className="absolute bottom-0 left-0 right-0 z-20" /> : null}
    </div>
  )
}
