import { LoadingShell } from '@/components/player/LoadingShell'
import { LOADING_PREPARE_PLAYER } from '@/player/loading-messages'

export default function EpisodeLoading() {
  return <LoadingShell message={LOADING_PREPARE_PLAYER} />
}
