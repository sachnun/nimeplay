import { getGenreList } from '#lib/server/utils/db/queries/genres'

export async function GET(): Promise<Response> {
  return Response.json({ data: await getGenreList() })
}
