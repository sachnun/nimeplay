import { Effect } from 'effect'
import type { EpisodeStream } from '@/shared/types/player'
import type { Http } from '@/server/net/http'
import { orderCandidates } from '@/modules/media/candidates'
import { prepareMirror } from '@/modules/media/prepare'

interface MirrorSource {
  name: string
  dataContent: string
}

interface MirrorGroup {
  quality: string
  sources: MirrorSource[]
}

const MAX_CONSECUTIVE_FAILURES = 2

export function resolveStreamFromMirrors(
  mirrors: MirrorGroup[],
  preferredQuality: string,
): Effect.Effect<EpisodeStream | null, never, Http> {
  return Effect.gen(function* () {
    const candidates = mirrors.flatMap(mirror =>
      mirror.sources.map(source => ({ dataContent: source.dataContent, quality: mirror.quality, name: source.name })),
    )
    const ordered = orderCandidates(candidates, mirrors, preferredQuality)
    let failures = 0
    for (const candidate of ordered) {
      const result = yield* prepareMirror(candidate.dataContent).pipe(
        Effect.catch(() => Effect.succeed({ playUrl: null, kind: null, ok: false })),
      )
      if (result.ok && result.playUrl && result.kind) {
        return { playUrl: result.playUrl, kind: result.kind, quality: candidate.quality }
      }
      failures += 1
      if (failures >= MAX_CONSECUTIVE_FAILURES) return null
    }
    return null
  })
}
