'use client'

import * as Slider from '@radix-ui/react-slider'
import { ChevronsLeft, ChevronsRight, FastForward, Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { useRef } from 'react'
import type { SkipTime } from '@/shared/types/player'
import { SEEK_FIRST_STEP } from '@/player/gestures'
import { formatTime } from '@/player/media'
import { ProgressTrack } from '@/components/player/ProgressTrack'

interface BottomControlsProps {
  autoSkip: boolean
  bufferedPct: number
  controlsVisible: boolean
  currentEpisodeNum: number
  currentTime: number
  duration: number
  episodeCount: number
  isFullscreen: boolean
  isMuted: boolean
  isPlaying: boolean
  isSeeking: boolean
  nextEpisode: { num: number } | null
  prevEpisode: { num: number } | null
  progress: number
  showEpisodes: boolean
  skipTimes: SkipTime[]
  volume: number
  onchangeVolume: (value: number) => void
  onnavigate: (episodeNumber: number) => void
  onseekCommit: (value: number) => void
  onseekPreview: (value: number) => void
  onseekStart: () => void
  ontoggleAutoSkip: () => void
  ontoggleEpisodes: () => void
  ontoggleFullscreen: () => void
  ontoggleMute: () => void
  ontogglePlay: () => void
}

export function BottomControls({
  autoSkip,
  bufferedPct,
  controlsVisible,
  currentEpisodeNum,
  currentTime,
  duration,
  episodeCount,
  isFullscreen,
  isMuted,
  isPlaying,
  isSeeking,
  nextEpisode,
  prevEpisode,
  progress,
  showEpisodes,
  skipTimes,
  volume,
  onchangeVolume,
  onnavigate,
  onseekCommit,
  onseekPreview,
  onseekStart,
  ontoggleAutoSkip,
  ontoggleEpisodes,
  ontoggleFullscreen,
  ontoggleMute,
  ontogglePlay,
}: BottomControlsProps) {
  const commitRef = useRef(false)

  function onSeekPointerDown() {
    commitRef.current = false
    onseekStart()
  }

  function onSeekRelease() {
    if (commitRef.current) return
    commitRef.current = true
    onseekCommit(currentTime)
  }

  function onSeekCommitValue(values: number[]) {
    commitRef.current = true
    onseekCommit(values[0])
  }

  function onSeekKeydown(event: React.KeyboardEvent<HTMLElement>) {
    const step = event.key === 'ArrowLeft' ? -SEEK_FIRST_STEP : event.key === 'ArrowRight' ? SEEK_FIRST_STEP : 0
    if (!step) return
    event.preventDefault()
    event.stopPropagation()
    onseekCommit(Math.max(0, Math.min(currentTime + step, duration || 0)))
  }

  function onVolumeInput(event: React.ChangeEvent<HTMLInputElement>) {
    onchangeVolume(Number(event.target.value))
  }

  const barHeight = isSeeking ? 'h-2' : 'h-1 group-hover/prog:h-2'

  return (
    <div
      className={`absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/90 via-black/50 to-transparent transition-opacity duration-300 pointer-events-none ${
        controlsVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        className={`px-4 md:px-8 pb-4 [@media_(hover:none)_and_(pointer:coarse)]:pb-[max(1rem,env(safe-area-inset-bottom))] pt-20 transition-opacity ${
          controlsVisible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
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
          onValueChange={([value]) => onseekPreview(value)}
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
            className={`block h-3.5 w-3.5 rounded-full bg-white shadow-md transition-[opacity,scale] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${
              isSeeking ? 'scale-110 opacity-100' : 'opacity-0 group-hover/prog:opacity-100'
            }`}
          />
          {isSeeking ? (
            <div
              className="absolute bottom-full -translate-x-1/2 mb-1 px-2 py-0.5 rounded bg-black/80 text-white text-xs font-mono font-medium tabular-nums pointer-events-none"
              style={{ left: `${Math.min(96, Math.max(4, progress))}%` }}
            >
              {formatTime(currentTime)}
            </div>
          ) : null}
        </Slider.Root>

        <div className="flex items-center gap-1 md:gap-2">
          <button className="w-9 h-9 player-btn text-white hover:text-white/80" aria-label={isPlaying ? 'Pause' : 'Play'} onClick={ontogglePlay}>
            {isPlaying ? (
              <Pause className="w-6 h-6" fill="currentColor" />
            ) : (
              <Play className="w-6 h-6" fill="currentColor" />
            )}
          </button>
          {prevEpisode ? (
            <button className="w-8 h-8 player-btn text-white/70 hover:text-white" aria-label="Episode sebelumnya" onClick={() => onnavigate(prevEpisode.num)}>
              <ChevronsLeft className="w-5 h-5" fill="currentColor" />
            </button>
          ) : null}
          {nextEpisode ? (
            <button className="w-8 h-8 player-btn text-white/70 hover:text-white" aria-label="Episode selanjutnya" onClick={() => onnavigate(nextEpisode.num)}>
              <ChevronsRight className="w-5 h-5" fill="currentColor" />
            </button>
          ) : null}
          <span className="text-xs text-white/70 font-mono font-medium tabular-nums select-none whitespace-nowrap">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
          <div className="flex-1" />
          {episodeCount > 1 ? (
            <button
              className={`hidden md:flex player-toggle ${
                showEpisodes ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
              onClick={ontoggleEpisodes}
            >
              EP {currentEpisodeNum}
            </button>
          ) : null}
          {skipTimes.length > 0 ? (
            <button
              className={`flex items-center gap-1 text-xs px-2.5 py-1.5 rounded transition-colors cursor-pointer ${
                autoSkip ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
              onClick={ontoggleAutoSkip}
            >
              <FastForward className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Auto Skip</span>
            </button>
          ) : null}
          <div className="group/vol relative flex items-center" role="group" aria-label="Volume">
            <button className="w-9 h-9 player-btn text-white/70 hover:text-white" aria-label="Mute" onClick={ontoggleMute}>
              {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <div className="hidden md:flex items-center overflow-hidden transition-all duration-200 w-0 opacity-0 group-hover/vol:w-20 group-hover/vol:opacity-100 group-hover/vol:ml-1">
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                aria-label="Volume"
                className="vol-slider w-full h-1 appearance-none rounded-full cursor-pointer touch-none"
                style={{
                  background: `linear-gradient(to right, #fff ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.3) ${(isMuted ? 0 : volume) * 100}%)`,
                }}
                onChange={onVolumeInput}
              />
            </div>
          </div>
          <button className="w-9 h-9 player-btn text-white/70 hover:text-white" aria-label="Fullscreen" onClick={ontoggleFullscreen}>
            {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </div>
  )
}
