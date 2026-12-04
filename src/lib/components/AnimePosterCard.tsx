'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, type ReactNode } from 'react'

interface AnimePosterCardProps {
  to: string
  thumbnail: string
  title: string
  badge?: string
  newEpisode?: boolean
  subtitle?: string
  resumeTo?: string
  progressPct?: number
  priority?: boolean
  fullRounded?: boolean
  overlay?: ReactNode
}

export function AnimePosterCard({
  to,
  thumbnail,
  title,
  badge = '',
  newEpisode = false,
  subtitle = '',
  resumeTo,
  progressPct,
  priority = false,
  fullRounded = false,
  overlay,
}: AnimePosterCardProps) {
  const router = useRouter()
  const prefetchedRef = useRef(false)

  function prefetchDetail() {
    if (prefetchedRef.current) return
    prefetchedRef.current = true
    router.prefetch(to, { kind: 'full' })
    void import('#lib/components/AnimeDetailModal').catch(() => {})
  }

  function openResume(event: React.MouseEvent) {
    event.stopPropagation()
    event.preventDefault()
    if (resumeTo) router.push(resumeTo)
  }

  return (
    <Link
      href={to}
      onPointerEnter={prefetchDetail}
      onFocus={prefetchDetail}
      onTouchStart={prefetchDetail}
      className={`block w-full max-w-[200px] overflow-hidden bg-card relative outline-none group hover:border-accent focus:border-accent hover:z-10 focus:z-10 [@media(max-height:600px)]:max-w-[150px] ${
        fullRounded ? 'rounded-lg' : 'rounded-t-lg'
      }`}
    >
      <div className="relative aspect-[3/4] overflow-hidden">
        <Image
          src={thumbnail}
          alt={title}
          width={300}
          height={400}
          priority={priority}
          sizes="(min-width: 640px) 200px, 50vw"
          className="object-cover w-full h-full"
        />
        {badge ? (
          <div
            className={`absolute top-2 right-2 text-xs px-2 py-0.5 rounded font-medium short-landscape:top-1.5 short-landscape:right-1.5 short-landscape:text-[10px] short-landscape:px-1.5 ${
              newEpisode ? 'bg-teal-500 text-white' : 'bg-zinc-700 text-zinc-200'
            }`}
          >
            {badge}
          </div>
        ) : null}
        {overlay}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/40 group-hover:from-black/60 to-transparent" />
        <div
          className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent p-3 short-landscape:px-2 ${resumeTo ? 'pb-5 short-landscape:pb-4 !pt-12' : 'pt-8 short-landscape:pt-6'}`}
        >
          <p className="text-sm font-semibold text-white leading-tight line-clamp-2 short-landscape:text-xs">{title}</p>
          {resumeTo ? (
            <button
              type="button"
              className="text-xs text-zinc-400 mt-1 cursor-pointer short-landscape:text-[10px] short-landscape:mt-0"
              onClick={openResume}
            >
              {subtitle}
            </button>
          ) : subtitle ? (
            <p className="text-xs text-zinc-400 mt-1 short-landscape:text-[10px] short-landscape:mt-0">{subtitle}</p>
          ) : null}
        </div>
        {resumeTo && progressPct !== undefined ? (
          <button
            type="button"
            aria-label="Lanjutkan menonton"
            className="absolute bottom-2 left-3 right-3 h-[3px] bg-white/20 rounded-full overflow-hidden cursor-pointer short-landscape:left-2 short-landscape:right-2 animate-[fadeSlideIn_250ms_ease-out]"
            onClick={openResume}
          >
            <span className="block h-full bg-white rounded-full" style={{ width: `${progressPct}%` }} />
          </button>
        ) : null}
      </div>
    </Link>
  )
}
