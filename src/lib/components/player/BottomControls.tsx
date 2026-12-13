'use client'

import { ChevronsLeft, ChevronsRight, FastForward, Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { useRef, useState } from 'react'
import type { SkipTime } from '#lib/types'
import { formatTime } from '#lib/player/media'
import { ProgressTrack } from './ProgressTrack'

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
  const trackRef = useRef<HTMLDivElement | null>(null)
  const activePointerRef = useRef<number | null>(null)
  const [dragging, setDragging] = useState(false)

  function timeAtX(clientX: number): number | null {
    const el = trackRef.current
    if (!el || !duration) return null
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return null
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    return ratio * duration
  }

  function onSeekPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !duration || !trackRef.current) return
    event.preventDefault()
    activePointerRef.current = event.pointerId
    setDragging(true)
    try {
      trackRef.current.setPointerCapture(event.pointerId)
    } catch (error) {
      console.warn('setPointerCapture failed', error)
    }
    onseekStart()
    const time = timeAtX(event.clientX)
    if (time !== null) onseekPreview(time)
  }

  function onSeekPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || event.pointerId !== activePointerRef.current) return
    const time = timeAtX(event.clientX)
    if (time !== null) onseekPreview(time)
  }

  function onSeekPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || event.pointerId !== activePointerRef.current) return
    const time = timeAtX(event.clientX)
    setDragging(false)
    activePointerRef.current = null
    if (time !== null) onseekCommit(time)
  }

  function onSeekPointerCancel() {
    if (!dragging) return
    setDragging(false)
    activePointerRef.current = null
    onseekCommit(currentTime)
  }

  function onSeekKeydown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowLeft' ? -5 : event.key === 'ArrowRight' ? 5 : 0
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
        <div
          ref={trackRef}
          className="group/prog relative w-full cursor-pointer py-3 touch-none"
          role="slider"
          tabIndex={0}
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={duration || 0}
          aria-valuenow={currentTime}
          onPointerDown={onSeekPointerDown}
          onPointerMove={onSeekPointerMove}
          onPointerUp={onSeekPointerUp}
          onPointerCancel={onSeekPointerCancel}
          onKeyDown={onSeekKeydown}
        >
          <ProgressTrack
            bufferedPct={bufferedPct}
            duration={duration}
            progress={progress}
            sizeClass={barHeight}
            skipTimes={skipTimes}
            thumbClass={isSeeking ? 'opacity-100 scale-110' : 'opacity-0 group-hover/prog:opacity-100'}
          />
          {dragging ? (
            <div
              className="absolute bottom-full -translate-x-1/2 mb-1 px-2 py-0.5 rounded bg-black/80 text-white text-xs font-mono font-medium tabular-nums pointer-events-none"
              style={{ left: `${Math.min(96, Math.max(4, progress))}%` }}
            >
              {formatTime(currentTime)}
            </div>
          ) : null}
        </div>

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
