import { streamResponse } from '@/modules/media/stream-handler'

export function GET(request: Request): Promise<Response> {
  const token = new URL(request.url).searchParams.get('t') || ''
  return streamResponse(request, token)
}
