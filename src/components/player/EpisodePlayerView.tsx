'use client'

import { ChevronsLeft, ChevronsRight, FastForward, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { EpisodePlayerProps } from '@/shared/types/player'
import { EpisodePlayerController } from '@/player/episode-player-controller'
import { SPEED_BOOST_RATE } from '@/player/gestures'
import { isHiddenSeekBarActive } from '@/player/interaction'
import { BottomControls } from '@/components/player/BottomControls'
import { EpisodeDrawer } from '@/components/player/EpisodeDrawer'
import { LoadingShell } from '@/components/player/LoadingShell'
import { SeekBar } from '@/components/player/SeekBar'
import { TopBar } from '@/components/player/TopBar'

export function EpisodePlayerView({ malId, episodeNumber, episode, episodes, animeTitle, animeThumbnail }: EpisodePlayerProps) {
  const router = useRouter()
  const player = useMemo(
    () =>
      new EpisodePlayerController(
        { malId, episodeNumber, episode, episodes, animeTitle, animeThumbnail },
        url => router.replace(url),
        url => window.history.replaceState(window.history.state, '', url),
      ),
    [malId, episodeNumber, episode, episodes, animeTitle, animeThumbnail, router],
  )
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot)
  const [overlayDragging, setOverlayDragging] = useState(false)
  const overlayActive =
    state.showNative && isHiddenSeekBarActive(state.controlsVisible, Boolean(state.seekIndicator), overlayDragging)
  const setContainer = useCallback((el: HTMLDivElement | null) => player.setContainer(el), [player])
  const setVideo = useCallback((el: HTMLVideoElement | null) => player.setVideo(el), [player])
  useEffect(() => {
    player.mount()
    return () => player.unmount()
  }, [player])

  return (
    <div
      ref={setContainer}
      data-spatial-disabled
      className={`player-shell fixed inset-0 bg-black z-50 ${state.controlsVisible ? 'cursor-default' : 'cursor-none'}`}
    >
      <video
        ref={setVideo}
        className={`absolute inset-0 w-full h-full object-contain ${state.showNative ? '' : 'hidden'}`}
        playsInline
        disableRemotePlayback
      />

      {state.showNative ? (
        <div
          className="absolute inset-0 z-10 touch-none select-none"
          role="presentation"
          onTouchStart={player.handleVideoTouchStart}
          onTouchMove={player.handleVideoTouchMove}
          onTouchEnd={player.handleVideoTouchEnd}
          onTouchCancel={player.handleVideoTouchCancel}
          onPointerDown={player.handleVideoPointerDown}
          onPointerMove={player.handleVideoPointerMove}
          onPointerUp={player.handleVideoPointerUp}
          onPointerCancel={player.handleVideoPointerCancel}
          onContextMenu={event => event.preventDefault()}
        />
      ) : null}

      {state.showLoading ? (
        <div
          className="absolute inset-0 z-10 touch-none select-none"
          role="button"
          tabIndex={-1}
          onTouchStart={player.handleLoadingTouchStart}
          onTouchMove={player.handleLoadingTouchMove}
          onTouchEnd={player.handleLoadingTouchEnd}
          onTouchCancel={player.handleLoadingTouchCancel}
          onDoubleClick={() => void player.toggleFullscreen()}
          onKeyDown={() => {}}
        >
          <LoadingShell
            className="absolute inset-0 bg-black"
            message={state.loadingMessage}
            header={false}
            controlsSkeleton={false}
          />
        </div>
      ) : null}

      {state.showEmpty ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-zinc-500">
          <span>Stream tidak tersedia</span>
          <button type="button" className="retry-link" onClick={() => player.retry()}>
            Coba lagi
          </button>
        </div>
      ) : null}

      {state.seekIndicator ? (
        <div
          className={`absolute top-0 bottom-0 z-[15] flex items-center justify-center pointer-events-none w-[30%] ${
            state.seekIndicator.side === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          <div
            key={state.seekIndicatorKey}
            className="flex flex-col items-center gap-1 animate-[seekBump_0.15s_ease-out]"
          >
            {state.seekIndicator.side === 'left' ? (
              <ChevronsLeft className="w-8 h-8 text-white" />
            ) : (
              <ChevronsRight className="w-8 h-8 text-white" />
            )}
            <span className="text-sm font-semibold text-white tabular-nums">{state.seekIndicator.seconds}s</span>
          </div>
        </div>
      ) : null}

      {state.showNative ? (
        <div
          className={`absolute inset-x-0 bottom-0 z-[21] px-4 md:px-8 pb-4 [@media_(hover:none)_and_(pointer:coarse)]:pb-[max(1rem,env(safe-area-inset-bottom))] pointer-events-none transition-opacity duration-200 ${
            overlayActive ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden={!overlayActive}
          inert={!overlayActive}
        >
          <div className="relative">
            <div className={overlayActive ? 'pointer-events-auto' : 'pointer-events-none'}>
              <SeekBar
                alwaysShowThumb
                isSeeking={state.isSeeking}
                onDragChange={setOverlayDragging}
                player={player}
                skipTimes={state.skipTimes}
              />
            </div>
            <div className="h-9" aria-hidden />
          </div>
        </div>
      ) : null}

      {state.volumeIndicator ? (
        <div className="overlay-center">
          <div className="hud-pill">
            {state.volumeIndicator.isMuted || state.volumeIndicator.volume === 0 ? (
              <VolumeX className="w-5 h-5 text-white" />
            ) : (
              <Volume2 className="w-5 h-5 text-white" />
            )}
            <span className="text-sm font-semibold text-white tabular-nums">
              {state.volumeIndicator.isMuted ? 0 : Math.round(state.volumeIndicator.volume * 100)}%
            </span>
          </div>
        </div>
      ) : null}

      {state.speedBoost ? (
        <div className="absolute inset-x-0 top-16 z-[15] flex justify-center pointer-events-none">
          <div className="hud-pill">
            <FastForward className="w-5 h-5 text-white" />
            <span className="text-sm font-semibold text-white">{SPEED_BOOST_RATE}x</span>
          </div>
        </div>
      ) : null}

      {state.showNative && !state.isPlaying && !state.showLoading && state.autoNextCountdown === null ? (
        <div
          className={`absolute inset-0 z-[11] flex items-center justify-center pointer-events-none transition-opacity duration-300 ${
            state.controlsVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <button
            className="relative w-16 h-16 md:w-20 md:h-20 rounded-full bg-white/15 flex items-center justify-center pointer-events-auto hover:bg-white/25 transition-colors cursor-pointer after:absolute after:-inset-8 after:content-['']"
            aria-label="Play"
            onClick={player.handleCenterButtonTap}
          >
            <Play className="w-8 h-8 md:w-10 md:h-10 text-white ml-1" fill="currentColor" />
          </button>
        </div>
      ) : null}

      {state.showNative && state.isPlaying && state.controlsVisible && !state.showLoading && state.autoNextCountdown === null ? (
        <div className="absolute inset-0 z-[11] flex items-center justify-center pointer-events-none">
          <button
            className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-white/15 flex items-center justify-center pointer-events-auto opacity-0 hover:opacity-100 hover:bg-white/25 transition duration-150 cursor-pointer"
            aria-label="Pause"
            onClick={player.handleCenterButtonTap}
          >
            <Pause className="w-8 h-8 md:w-10 md:h-10 text-white" fill="currentColor" />
          </button>
        </div>
      ) : null}

      <TopBar
        malId={malId}
        title={animeTitle}
        episodeCount={episodes.length}
        currentEpisodeNum={state.currentEpisodeNum}
        controlsVisible={state.controlsVisible}
        showEpisodes={state.showEpisodes}
        onToggleEpisodes={player.toggleEpisodesPanel}
      />

      {state.autoNextCountdown !== null ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 z-30">
          <p className="text-zinc-200 text-lg mb-4">
            Episode selanjutnya dalam <span className="font-semibold text-white">{state.autoNextCountdown}</span> detik
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              className="px-5 py-2 bg-zinc-100 hover:bg-white text-zinc-900 text-sm font-medium rounded-md transition-colors cursor-pointer"
              onClick={player.goNextNow}
            >
              Putar Sekarang
            </button>
            <button
              type="button"
              className="px-5 py-2 bg-zinc-700 hover:bg-zinc-600 text-zinc-200 text-sm font-medium rounded-md transition-colors cursor-pointer"
              onClick={player.cancelAutoNext}
            >
              Batal
            </button>
          </div>
        </div>
      ) : null}

      {state.showNative || state.resolving ? (
        <BottomControls
          autoSkip={state.autoSkip}
          controlsVisible={state.controlsVisible}
          currentEpisodeNum={state.currentEpisodeNum}
          episodeCount={episodes.length}
          hideSeekBar={overlayDragging}
          isFullscreen={state.isFullscreen}
          isMuted={state.isMuted}
          isPlaying={state.isPlaying}
          isSeeking={state.isSeeking}
          nextEpisode={state.nextEpisode}
          player={player}
          prevEpisode={state.prevEpisode}
          showEpisodes={state.showEpisodes}
          skipTimes={state.skipTimes}
          volume={state.volume}
          onChangeVolume={player.changeVolume}
          onNavigate={player.navigateEpisode}
          onToggleAutoSkip={player.toggleAutoSkip}
          onToggleEpisodes={player.toggleEpisodesPanel}
          onToggleFullscreen={player.toggleFullscreen}
          onToggleMute={player.toggleMute}
          onTogglePlay={player.togglePlay}
        />
      ) : null}

      {state.showEpisodes && episodes.length > 1 ? (
        <EpisodeDrawer
          malId={malId}
          episodes={episodes}
          currentEpisodeNumber={state.currentEpisodeNum}
          onClose={player.toggleEpisodesPanel}
          onNavigate={player.navigateEpisode}
        />
      ) : null}
    </div>
  )
}
