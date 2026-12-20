'use client'

import type { SkipTime } from '@/shared/types/player'

interface ProgressTrackProps {
  bufferedPct: number
  duration: number
  progress: number
  sizeClass: string
  skipTimes: SkipTime[]
  thumbClass?: string
}

export function ProgressTrack({ bufferedPct, duration, progress, sizeClass, skipTimes, thumbClass }: ProgressTrackProps) {
  return (
    <>
      <div
        className={`absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-white/20 transition-[height] ${sizeClass}`}
      >
        <div
          className="h-full w-full origin-left rounded-full bg-white/30"
          style={{ transform: `scaleX(${Math.min(bufferedPct, 100) / 100})` }}
        />
      </div>
      {duration > 0
        ? skipTimes.map(skip => (
            <div
              key={`${skip.skipType}-${skip.interval.startTime}`}
              className={`absolute top-1/2 -translate-y-1/2 rounded-full transition-[height] ${
                skip.skipType === 'op' || skip.skipType === 'mixed-op' ? 'bg-white/35' : 'bg-white/15'
              } ${sizeClass}`}
              style={{
                left: `${(skip.interval.startTime / duration) * 100}%`,
                width: `${((skip.interval.endTime - skip.interval.startTime) / duration) * 100}%`,
              }}
            />
          ))
        : null}
      <div
        className={`absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-full transition-[height] ${sizeClass}`}
      >
        <div
          className="h-full w-full origin-left bg-white"
          style={{ transform: `scaleX(${Math.min(progress, 100) / 100})` }}
        />
      </div>
      {thumbClass ? (
        <div
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md transition-opacity ${thumbClass}`}
          style={{ left: `${progress}%` }}
        />
      ) : null}
    </>
  )
}
