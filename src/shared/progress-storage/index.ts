export type { WatchProgress, WatchProgressStatus } from '@/shared/types/player'
export type { ProgressChange } from './events'
export { subscribeProgressChanges, subscribeRemoteProgress } from './events'
export { getAutoSkip, setAutoSkip } from './prefs'
export {
  episodeOpacity,
  progressKey,
  selectLatestEpisodeProgress,
  statusFromRatio,
} from './progress-status'
export {
  applyRemoteAnimeProgress,
  applyRemoteLatestProgress,
  setProgressMode,
  type ProgressRemoteStore,
} from './remote-progress'
export {
  clearAllProgress,
  clearLocalProgress,
  getContinueWatching,
  getEpisodeProgressMap,
  getEpisodeStatus,
  getAllProgress,
  getProgress,
  markWatched,
  removeAnimeProgress,
  removeEpisodeProgress,
  saveProgress,
} from './repository'
