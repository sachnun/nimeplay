'use client'

import { useRef, useState } from 'react'
import type { SkipTime } from '#lib/types'
import { formatTime } from '#lib/player/media'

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
          <div className={`absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full bg-white/20 transition-[height] ${barHeight}`} />
          <div
            className={`absolute top-1/2 left-0 -translate-y-1/2 rounded-full bg-white/30 transition-[height] ${barHeight}`}
            style={{ width: `${bufferedPct}%` }}
          />
          {skipTimes.map(skip => (
            <div
              key={`${skip.skipType}-${skip.interval.startTime}`}
              className={`absolute top-1/2 -translate-y-1/2 rounded-full transition-[height] ${
                skip.skipType === 'op' || skip.skipType === 'mixed-op' ? 'bg-white/35' : 'bg-white/15'
              } ${barHeight}`}
              style={{
                left: `${(skip.interval.startTime / duration) * 100}%`,
                width: `${((skip.interval.endTime - skip.interval.startTime) / duration) * 100}%`,
              }}
            />
          ))}
          <div
            className={`absolute top-1/2 left-0 -translate-y-1/2 rounded-full bg-white transition-[height] ${barHeight}`}
            style={{ width: `${progress}%` }}
          />
          <div
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md transition-opacity ${
              isSeeking ? 'opacity-100 scale-110' : 'opacity-0 group-hover/prog:opacity-100'
            }`}
            style={{ left: `${progress}%` }}
          />
          {dragging ? (
            <div
              className="absolute bottom-full -translate-x-1/2 mb-1 px-2 py-0.5 rounded bg-black/80 text-white text-xs font-mono tabular-nums pointer-events-none"
              style={{ left: `${Math.min(96, Math.max(4, progress))}%` }}
            >
              {formatTime(currentTime)}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-1 md:gap-2">
          <button className="w-9 h-9 player-btn text-white hover:text-white/80" aria-label={isPlaying ? 'Pause' : 'Play'} onClick={ontogglePlay}>
            {isPlaying ? (
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>
          {prevEpisode ? (
            <button className="w-8 h-8 player-btn text-white/70 hover:text-white" aria-label="Episode sebelumnya" onClick={() => onnavigate(prevEpisode.num)}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6 6h2v12H6V6zm3.5 6l8.5 6V6l-8.5 6z" />
              </svg>
            </button>
          ) : null}
          {nextEpisode ? (
            <button className="w-8 h-8 player-btn text-white/70 hover:text-white" aria-label="Episode selanjutnya" onClick={() => onnavigate(nextEpisode.num)}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M16 18h2V6h-2v12zM4 18l8.5-6L4 6v12z" />
              </svg>
            </button>
          ) : null}
          <span className="text-xs text-white/70 font-mono tabular-nums select-none whitespace-nowrap">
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
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
              <span className="hidden md:inline">Auto Skip</span>
            </button>
          ) : null}
          <div className="group/vol relative flex items-center" role="group" aria-label="Volume">
            <button className="w-9 h-9 player-btn text-white/70 hover:text-white" aria-label="Mute" onClick={ontoggleMute}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path
                  d={
                    isMuted || volume === 0
                      ? 'M4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z'
                      : 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z'
                  }
                />
              </svg>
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
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d={
                  isFullscreen
                    ? 'M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25'
                    : 'M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15'
                }
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
