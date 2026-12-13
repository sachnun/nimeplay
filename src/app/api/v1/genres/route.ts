import { getGenreList } from '@/modules/catalog/genres'

export async function GET(): Promise<Response> {
  return Response.json({ data: await getGenreList() })
}
