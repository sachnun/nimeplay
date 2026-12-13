export function jsonError(status: number, message: string): Response {
  return Response.json({ message }, { status })
}

export function notFound(message = 'Not found'): Response {
  return jsonError(404, message)
}
