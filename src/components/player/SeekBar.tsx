'use client'

import * as Slider from '@radix-ui/react-slider'
import { useRef, useSyncExternalStore } from 'react'
import type { SkipTime } from '@/shared/types/player'
import type { EpisodePlayerController } from '@/player/episode-player-controller'
import { SEEK_FIRST_STEP } from '@/player/gestures'
import { formatDuration } from '@/player/time'
import { ProgressTrack } from '@/components/player/ProgressTrack'

interface SeekBarProps {
  alwaysShowThumb?: boolean
  isSeeking: boolean
  onDragChange?: (dragging: boolean) => void
  player: EpisodePlayerController
  skipTimes: SkipTime[]
}

export function useProgress(player: EpisodePlayerController) {
  return useSyncExternalStore(player.subscribeProgress, player.getProgressSnapshot, player.getProgressSnapshot)
}

export function SeekBar({ alwaysShowThumb = false, isSeeking, onDragChange, player, skipTimes }: SeekBarProps) {
  const { bufferedPct, currentTime, duration, progress } = useProgress(player)
  const commitRef = useRef(false)
  const barHeight = isSeeking ? 'h-2' : 'h-1 group-hover/prog:h-2'

  function onSeekPointerDown() {
    commitRef.current = false
    onDragChange?.(true)
    player.onSeekStart()
  }

  function onSeekRelease() {
    onDragChange?.(false)
    if (commitRef.current) return
    commitRef.current = true
    player.onSeekCommit(currentTime)
  }

  function onSeekCommitValue(values: number[]) {
    onDragChange?.(false)
    commitRef.current = true
    player.onSeekCommit(values[0])
  }

  function onSeekKeydown(event: React.KeyboardEvent<HTMLElement>) {
    const step = event.key === 'ArrowLeft' ? -SEEK_FIRST_STEP : event.key === 'ArrowRight' ? SEEK_FIRST_STEP : 0
    if (!step) return
    event.preventDefault()
    event.stopPropagation()
    player.onSeekCommit(Math.max(0, Math.min(currentTime + step, duration || 0)))
  }

  const thumbVisibility = isSeeking
    ? 'scale-110 opacity-100'
    : alwaysShowThumb
      ? 'opacity-100'
      : 'opacity-0 group-hover/prog:opacity-100'

  return (
    <Slider.Root
      className="group/prog relative flex h-7 w-full cursor-pointer touch-none select-none items-center"
      value={[Math.min(currentTime, duration || 0)]}
      min={0}
      max={duration || 1}
      step={0.1}
      disabled={duration <= 0}
      aria-label="Seek"
      onPointerDown={onSeekPointerDown}
      onPointerUp={onSeekRelease}
      onPointerCancel={onSeekRelease}
      onValueChange={([value]) => player.onSeekPreview(value)}
      onValueCommit={onSeekCommitValue}
      onKeyDownCapture={onSeekKeydown}
    >
      <Slider.Track className="relative h-3.5 flex-1">
        <ProgressTrack
          bufferedPct={bufferedPct}
          duration={duration}
          progress={progress}
          sizeClass={barHeight}
          skipTimes={skipTimes}
        />
      </Slider.Track>
      <Slider.Thumb
        className={`block h-3.5 w-3.5 rounded-full bg-white shadow-md transition-[opacity,scale] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${thumbVisibility}`}
      />
      {isSeeking ? (
        <div
          className="absolute bottom-full -translate-x-1/2 mb-1 px-2 py-0.5 rounded bg-black/80 text-white text-xs font-mono font-medium tabular-nums pointer-events-none"
          style={{ left: `${Math.min(96, Math.max(4, progress))}%` }}
        >
          {formatDuration(currentTime)}
        </div>
      ) : null}
    </Slider.Root>
  )
}
