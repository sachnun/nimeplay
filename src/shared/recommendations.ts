export const RECOMMENDATION_HISTORY_LIMIT = 100

export interface RecommendationHistoryItem {
  malId: number
  episodeNumber: number
  currentTime: number
  duration: number
  updatedAt: number
}

export function recommendationHistorySignature(history: RecommendationHistoryItem[]): string {
  return history.map(item => `${item.malId}:${item.episodeNumber}:${item.updatedAt}`).join('|')
}
