import { tokenFromStreamPath } from '@/modules/media/stream'
import { streamResponse } from '@/modules/media/stream-handler'

export function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
  return params.then(resolved => streamResponse(request, tokenFromStreamPath(resolved.path)))
}
