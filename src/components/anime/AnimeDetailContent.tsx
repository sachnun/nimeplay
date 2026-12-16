import type { AnimeDetail } from '@/shared/types'
import { AnimeDetailView } from '@/components/anime/AnimeDetail'

export function AnimeDetailContent({ anime, hideBack = false }: { anime: AnimeDetail; hideBack?: boolean }) {
  return (
    <AnimeDetailView
      malId={anime.malId}
      title={anime.title}
      japaneseTitle={anime.japanese || undefined}
      thumbnail={anime.thumbnail}
      genres={anime.genres}
      hideBack={hideBack}
      otakudesu={{
        score: anime.score,
        status: anime.status,
        type: anime.type,
        duration: anime.duration,
        studio: anime.studio,
        releaseDate: anime.releaseDate,
      }}
      episodes={anime.episodes.map(entry => entry.number)}
      synopsis={anime.synopsis}
      characters={anime.characters}
      relations={anime.relations ?? []}
    />
  )
}
