import { tokenFromStreamPath } from '#lib/server/utils/media/stream'
import { streamResponse } from '#lib/server/utils/media/stream-handler'

export function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
  return params.then(resolved => streamResponse(request, tokenFromStreamPath(resolved.path)))
}
