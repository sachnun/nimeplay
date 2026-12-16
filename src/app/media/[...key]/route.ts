import { getCachedMedia, isValidMediaKey } from '@/modules/media/storage'
import { jsonError } from '@/server/http/responses'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
): Promise<Response> {
  const key = (await params).key.join('/')
  if (!key) return jsonError(400, 'Missing media key')
  if (!isValidMediaKey(key)) return jsonError(404, 'Not found')

  const cached = await getCachedMedia(key)
  if (!cached) return jsonError(404, 'Not found')

  const headers: Record<string, string> = {
    'Content-Type': cached.contentType,
    'X-Robots-Tag': 'noindex, noimageindex',
  }
  if (cached.etag) headers.ETag = cached.etag
  return new Response(cached.body, { headers })
}
