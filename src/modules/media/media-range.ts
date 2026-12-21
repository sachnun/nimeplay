import { MEDIA_WINDOW_BYTES } from '@/server/config'

export interface ByteRange {
  start: number
  end: number | null
}

const CONTENT_RANGE = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i

export function normalizeRange(range: string | undefined, windowBytes: number = MEDIA_WINDOW_BYTES): string | undefined {
  if (!range) return undefined
  const parsed = parseRange(range)
  if (!parsed) return range
  const maxEnd = parsed.start + windowBytes - 1
  const end = parsed.end === null ? maxEnd : Math.min(parsed.end, maxEnd)
  return `bytes=${parsed.start}-${end}`
}

export function parseRange(value: string | undefined): ByteRange | null {
  if (!value) return null
  const match = /^bytes=(\d+)-(\d*)$/i.exec(value.trim())
  if (!match) return null
  const start = Number(match[1])
  const end = match[2] ? Number(match[2]) : null
  if (!Number.isFinite(start) || start < 0) return null
  if (end !== null && (!Number.isFinite(end) || end < start)) return null
  return { start, end }
}

export function sliceBody(
  body: ReadableStream<Uint8Array> | null,
  start: number,
  count: number,
): ReadableStream<Uint8Array> | null {
  if (!body) return null
  const reader = body.getReader()
  let skipped = 0
  let sent = 0
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) {
          controller.close()
          return
        }
        let value = chunk.value
        if (skipped < start) {
          const skip = start - skipped
          if (value.byteLength <= skip) {
            skipped += value.byteLength
            continue
          }
          value = value.subarray(skip)
          skipped = start
        }
        const remaining = count - sent
        if (value.byteLength >= remaining) {
          controller.enqueue(value.subarray(0, remaining))
          await reader.cancel().catch(() => {})
          controller.close()
          return
        }
        sent += value.byteLength
        controller.enqueue(value)
        return
      }
    },
    cancel: reason => {
      void reader.cancel(reason).catch(() => {})
    },
  })
}

export function limitPartial(res: Response, windowBytes: number, contentType: string | null): Response | null {
  const match = CONTENT_RANGE.exec(res.headers.get('content-range')?.trim() ?? '')
  if (!match) return null
  const start = Number(match[1])
  const end = Number(match[2])
  const span = end - start + 1
  const length = Number(res.headers.get('content-length'))
  const actual = Number.isFinite(length) && length > 0 ? Math.min(length, span) : span
  if (actual <= windowBytes) return null
  const body = sliceBody(res.body, 0, windowBytes)
  if (!body) return null
  return new Response(body, {
    status: 206,
    headers: {
      'Content-Type': contentType || 'application/octet-stream',
      'Content-Range': `bytes ${start}-${start + windowBytes - 1}/${match[3]}`,
      'Content-Length': String(windowBytes),
      'Accept-Ranges': 'bytes',
    },
  })
}

export function rangedResponse(
  res: Response,
  range: ByteRange,
  total: number,
  contentType: string | null,
): Response | null {
  const end = Math.min(range.end ?? total - 1, total - 1)
  if (range.start >= total || end < range.start) return null
  const body = sliceBody(res.body, range.start, end - range.start + 1)
  if (!body) return null
  return new Response(body, {
    status: 206,
    headers: {
      'Content-Type': contentType || 'application/octet-stream',
      'Content-Range': `bytes ${range.start}-${end}/${total}`,
      'Content-Length': String(end - range.start + 1),
      'Accept-Ranges': 'bytes',
    },
  })
}
