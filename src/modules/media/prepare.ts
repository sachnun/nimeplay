import { Effect } from 'effect'
import { sourcePriority } from '@/shared/utils/mirror'
import { DEFAULT_QUALITY, qualityRank } from '@/shared/utils/quality'
import { extractStreamUrl, probeStream } from '@/modules/extractors/registry'
import { isPlaceholderStreamUrl } from '@/modules/extractors/hosts'
import { megaKeyFromUrl } from '@/modules/media/mega'
import { decodeSourceRef } from '@/modules/sources/ref'
import { streamPlayPath } from '@/modules/media/stream'
import { splitSource, resolveMirror } from '@/modules/sources/registry'
import type { Http } from '@/server/net/http'
import type { NetError } from '@/server/net/rate'

interface PrepareResult {
  playUrl: string | null
  kind: 'hls' | 'file' | null
  ok: boolean
}

interface MirrorSource {
  name: string
  dataContent: string
}

interface MirrorGroup {
  quality: string
  sources: MirrorSource[]
}

interface DefaultMirrorCandidate {
  dataContent: string
  quality: string
  name: string
}

function emptyPrepareResult(): PrepareResult {
  return { playUrl: null, kind: null, ok: false }
}

export function selectDefaultCandidate(mirrors: MirrorGroup[]): DefaultMirrorCandidate | null {
  const sorted = mirrors.toSorted((a, b) => qualityRank(a.quality) - qualityRank(b.quality))
  const startIdx = sorted.findIndex(m => m.quality === DEFAULT_QUALITY)
  const ordered = startIdx > 0 ? [...sorted.slice(startIdx), ...sorted.slice(0, startIdx)] : sorted
  for (const mirror of ordered) {
    const best = mirror.sources.toSorted((a, b) => sourcePriority(a.name) - sourcePriority(b.name))[0]
    if (best) return { dataContent: best.dataContent, quality: mirror.quality, name: best.name }
  }
  return null
}

export function prepareMirror(dataContent: string): Effect.Effect<PrepareResult, NetError, Http> {
  return Effect.gen(function* () {
    const mirrorId = yield* Effect.promise(() => decodeSourceRef(dataContent))
    if (!mirrorId || isPlaceholderStreamUrl(mirrorId)) return emptyPrepareResult()
    const embedUrl = yield* resolveMirror(mirrorId)
    if (!embedUrl || isPlaceholderStreamUrl(embedUrl)) return emptyPrepareResult()
    const directUrl = yield* Effect.promise(() => extractStreamUrl(embedUrl))
    if (!directUrl || isPlaceholderStreamUrl(directUrl)) return emptyPrepareResult()
    const source = splitSource(mirrorId)?.source
    const hint = source?.proxy ? yield* source.proxy(directUrl).pipe(Effect.catch(() => Effect.succeed(null))) : null
    const hintHeaders = hint?.headers && Object.keys(hint.headers).length > 0 ? hint.headers : undefined
    const megaKey = megaKeyFromUrl(directUrl)
    if (megaKey) {
      const playUrl = yield* Effect.promise(() =>
        streamPlayPath(directUrl.slice(0, directUrl.indexOf('#')), hintHeaders, megaKey),
      )
      return { playUrl, kind: 'file', ok: true }
    }
    const probe = yield* Effect.promise(() => probeStream(directUrl, hintHeaders))
    const playUrl = yield* Effect.promise(() => streamPlayPath(directUrl, hintHeaders))
    return { playUrl, kind: probe.kind, ok: probe.ok }
  })
}
