import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { resolveAnimeBadge, resolveAnimeUnaffected, useEasterEgg, type AnimeBadgeType } from '@/shared/easter-egg'

interface AnimePosterCardProps {
  malId: number
  to: string
  thumbnail: string
  title: string
  badge?: string
  badgeType?: AnimeBadgeType
  newEpisode?: boolean
  subtitle?: string
  resumeTo?: string
  progressPct?: number
  priority?: boolean
  fullRounded?: boolean
  overlay?: ReactNode
}

export function AnimePosterCard({
  malId,
  to,
  thumbnail,
  title,
  badge = '',
  badgeType = 'episode',
  newEpisode = false,
  subtitle = '',
  resumeTo,
  progressPct,
  priority = false,
  fullRounded = false,
  overlay,
}: AnimePosterCardProps) {
  const easterEgg = useEasterEgg()
  const unaffected = easterEgg && badgeType === 'episode' ? resolveAnimeUnaffected(malId) : false
  const displayBadge = resolveAnimeBadge(badge, badgeType, easterEgg, unaffected)
  const hasResume = resumeTo !== undefined && progressPct !== undefined
  const [hadResume] = useState(hasResume)
  const animateResume = hasResume && !hadResume
  const className = `anime-card block w-full max-w-[200px] bg-card relative group hover:z-10 focus-within:z-10 [@media(max-height:600px)]:max-w-[150px] ${
    fullRounded ? 'rounded-lg' : 'rounded-t-lg'
  }`

  return (
    <div className={className} data-anime-card={malId}>
      <div className="relative aspect-[3/4] overflow-hidden rounded-[inherit] [content-visibility:auto]">
        <Link
          href={to}
          prefetch={false}
          aria-label={title}
          data-card-link
          className="absolute inset-0 z-10 rounded-[inherit]"
        />
        <img
          src={thumbnail}
          alt={title}
          width={300}
          height={400}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          className="object-cover w-full h-full"
        />
        <div aria-hidden="true" className="poster-gloss" />
        {displayBadge ? (
          <div
            className={`absolute top-2 right-2 text-xs px-2 py-0.5 rounded font-medium short-landscape:top-1.5 short-landscape:right-1.5 short-landscape:text-[11px] short-landscape:px-1.5 ${
              newEpisode ? 'bg-teal-500 text-white' : 'bg-zinc-700 text-zinc-200'
            }`}
          >
            {displayBadge}
          </div>
        ) : null}
        {overlay ? (
          <div className="pointer-events-none absolute inset-0 z-30 [&>*]:pointer-events-auto">{overlay}</div>
        ) : null}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/40 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 to-transparent opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" />
        <div
          className={`pointer-events-none absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent p-3 short-landscape:px-2 ${resumeTo ? 'pb-5 short-landscape:pb-4 !pt-12' : 'pt-8 short-landscape:pt-6'}`}
        >
          <p className="text-sm font-medium text-white leading-snug tracking-[-0.006em] line-clamp-2 short-landscape:text-xs">
            {title}
          </p>
          {resumeTo ? (
            <Link
              href={resumeTo}
              prefetch={false}
              className="pointer-events-auto relative z-20 block text-xs text-zinc-400 mt-1 cursor-pointer short-landscape:text-[11px] short-landscape:mt-0 after:absolute after:-inset-x-3 after:-top-1 after:-bottom-5 after:content-[''] short-landscape:after:-inset-x-2 short-landscape:after:-bottom-4"
            >
              {subtitle}
            </Link>
          ) : subtitle ? (
            <p className="text-xs text-zinc-400 mt-1 short-landscape:text-[11px] short-landscape:mt-0">{subtitle}</p>
          ) : null}
        </div>
        {resumeTo && progressPct !== undefined ? (
          <Link
            href={resumeTo}
            prefetch={false}
            aria-label={`Resume ${title}`}
            className={`absolute bottom-2 left-3 right-3 z-20 h-[3px] bg-white/20 rounded-full overflow-hidden cursor-pointer short-landscape:left-2 short-landscape:right-2 ${animateResume ? 'animate-[fadeSlideIn_250ms_ease-out]' : ''}`}
          >
            <span className="block h-full bg-white rounded-full" style={{ width: `${progressPct}%` }} />
          </Link>
        ) : null}
      </div>
    </div>
  )
}
