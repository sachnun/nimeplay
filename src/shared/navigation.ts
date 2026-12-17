export function animePath(malId: number): string {
  return `/anime/${malId}`
}

export function episodePath(malId: number, episodeNumber: number): string {
  return `/anime/${malId}/${episodeNumber}`
}
