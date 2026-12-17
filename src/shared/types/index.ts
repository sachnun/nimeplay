export interface Genre {
  name: string
  slug: string
}

export type AnimeStatus = 'ONGOING' | 'COMPLETED'

export interface AnimeCard {
  malId: number
  title: string
  thumbnail: string
  episode: string
  day: string
  date: string
  rating?: string
  status: AnimeStatus
}

export interface SearchResult {
  malId: number
  title: string
  thumbnail: string
  genres: string
  status: string
  rating: string
}

export interface GenreAnimeCard {
  malId: number
  title: string
  thumbnail: string
  episodes: string
  rating: string
  genres: string
  date: string
  status: AnimeStatus
}

export type AnimeRelationType = 'prequel' | 'sequel' | 'related' | 'recommendation'

export interface AnimeRelation {
  malId: number
  title: string
  thumbnail: string
  relation: AnimeRelationType
  season: string
  episodeCount: number
  status: AnimeStatus
}

export interface AnimeDetail {
  malId: number
  title: string
  japanese: string
  score: string
  producer: string
  type: string
  status: string
  totalEpisode: string
  duration: string
  releaseDate: string
  studio: string
  genres: Genre[]
  thumbnail: string
  synopsis: string
  season?: string
  episodes: { number: number; date: string }[]
  characters: AnimeCharacter[]
  relations: AnimeRelation[]
}

export interface AnimeCharacter {
  name: string
  imageUrl: string
  role: 'Main' | 'Supporting'
  voiceActor?: { name: string; imageUrl: string }
}
