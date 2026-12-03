import { openApiDocument } from '#lib/server/utils/openapi'


export function GET(): Response {
  return Response.json(openApiDocument)
}
