'use client'

import { animePath, episodePath } from '@/shared/navigation'
import { useSeededProgress } from '@/shared/progress-map'
import { resumeTarget } from '@/shared/progress-resume'
import type { AnimeRelation } from '@/shared/types'
import { AnimePosterCard } from '@/components/anime/AnimePosterCard'

const RELATION_LABEL: Record<AnimeRelation['relation'], string> = {
  prequel: 'Prequel',
  sequel: 'Sequel',
  related: 'Related',
  recommendation: 'Recommended',
}

export function RelatedAnime({ relations }: { relations: AnimeRelation[] }) {
  const { progress: progressMap } = useSeededProgress()
  if (relations.length === 0) return null

  return (
    <section className="@container [content-visibility:auto] [contain-intrinsic-size:auto_320px]">
      <h2 className="section-heading mb-3">Related Anime</h2>
      <div className="anime-grid">
        {relations.map((relation, index) => {
          const progress = progressMap.get(relation.malId)
          const resume = progress
            ? resumeTarget(progress, { status: relation.status, latestEpisode: relation.episodeCount })
            : null
          const showLabel = relation.relation === 'prequel' || relation.relation === 'sequel'
          const badge = showLabel
            ? RELATION_LABEL[relation.relation]
            : relation.episodeCount > 0
              ? `${relation.episodeCount} Eps`
              : ''
          return (
            <AnimePosterCard
              key={relation.malId}
              malId={relation.malId}
              to={animePath(relation.malId)}
              thumbnail={relation.thumbnail}
              title={relation.title}
              badge={badge}
              badgeType={showLabel ? 'label' : 'episode'}
              subtitle={resume ? resume.label : relation.season}
              resumeTo={resume ? episodePath(relation.malId, resume.episodeNumber) : undefined}
              progressPct={resume ? resume.progressPct : undefined}
              priority={index < 6}
            />
          )
        })}
      </div>
    </section>
  )
}
