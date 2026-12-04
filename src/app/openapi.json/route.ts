import { openApiDocument } from '#lib/server/utils/openapi'


export function GET(): Response {
  return Response.json(openApiDocument, {
    headers: { 'cache-control': 'public, max-age=86400, s-maxage=86400' },
  })
}
