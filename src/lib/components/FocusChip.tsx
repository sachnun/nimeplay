'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, type ReactNode } from 'react'
import { plainClick, useFocusTarget } from '#lib/focus-target'
import { scrollOnNavigate } from '#lib/navigation'

interface FocusChipBase {
  focusKey: string
  className?: string
  title?: string
  'aria-label'?: string
  'aria-current'?: 'true' | boolean
  'data-active'?: string
}

interface FocusChipButton extends FocusChipBase {
  onClick: () => void
  href?: undefined
}

interface FocusChipLink extends FocusChipBase {
  href: string
  onClick?: () => void
  prefetch?: boolean
  newTab?: boolean
}

type FocusChipProps = (FocusChipButton | FocusChipLink) & { children: ReactNode }

export function FocusChip({ focusKey, className, title, children, ...rest }: FocusChipProps) {
  const router = useRouter()
  const href = 'href' in rest ? rest.href : undefined
  const newTab = 'newTab' in rest && rest.newTab === true
  const open = useCallback(() => {
    if (href) router.push(href, { scroll: scrollOnNavigate(href) })
  }, [href, router])

  const { ref } = useFocusTarget({
    focusKey,
    onEnterPress: newTab ? undefined : href ? open : rest.onClick,
  })

  const shared = {
    ref,
    title,
    'data-focus-key': focusKey,
    'data-active': 'data-active' in rest ? rest['data-active'] : undefined,
    'aria-label': 'aria-label' in rest ? rest['aria-label'] : undefined,
    'aria-current': 'aria-current' in rest ? rest['aria-current'] : undefined,
    className,
  }

  if (href) {
    return (
      <Link
        {...shared}
        href={href}
        prefetch={'prefetch' in rest ? Boolean(rest.prefetch) : false}
        draggable="false"
        target={newTab ? '_blank' : undefined}
        rel={newTab ? 'noopener' : undefined}
        onClick={
          newTab
            ? undefined
            : event => {
                if (!plainClick(event)) return
                event.preventDefault()
                open()
                if ('onClick' in rest) rest.onClick?.()
              }
        }
      >
        {children}
      </Link>
    )
  }

  return (
    <button {...shared} type="button" onClick={rest.onClick}>
      {children}
    </button>
  )
}
