export interface MalCharacter {
  name: string
  imageUrl: string
  role: 'Main' | 'Supporting'
  voiceActor?: { name: string; imageUrl: string }
}

export interface MalSearchEntry {
  id: number
  anilistId?: number
  title: string
  titles: string[]
  format?: string | null
  status?: string | null
  poster?: string | null
  score?: number | null
  popularity?: number | null
  season?: string | null
  year?: number | null
  genres?: string[]
}

export interface MalAnimeRelation {
  malId: number
  relation: 'prequel' | 'sequel' | 'related' | 'recommendation'
}

export interface MalAnime {
  malId: number
  title: string
  titles: string[]
  type: string | null
  poster: string | null
  synopsis: string
  score: number | null
  rank: number | null
  popularity: number | null
  status: 'ONGOING' | 'COMPLETED' | 'UPCOMING' | null
  season: string | null
  year: number | null
  trailerId: string | null
  studio: string | null
  episodeTotal: number | null
  day: number | null
  genres: string[]
  characters: MalCharacter[]
  relations: MalAnimeRelation[]
}
