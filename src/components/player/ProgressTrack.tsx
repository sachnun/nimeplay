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
        className={`absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full bg-white/20 transition-[height] ${sizeClass}`}
      />
      <div
        className={`absolute top-1/2 left-0 -translate-y-1/2 rounded-full bg-white/30 transition-[height] ${sizeClass}`}
        style={{ width: `${bufferedPct}%` }}
      />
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
        className={`absolute top-1/2 left-0 -translate-y-1/2 rounded-full bg-white transition-[height] ${sizeClass}`}
        style={{ width: `${progress}%` }}
      />
      {thumbClass ? (
        <div
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md transition-opacity ${thumbClass}`}
          style={{ left: `${progress}%` }}
        />
      ) : null}
    </>
  )
}
