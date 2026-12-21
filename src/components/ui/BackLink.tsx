'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ComponentProps, MouseEvent } from 'react'
import { canNavigateBack } from '@/shared/navigation'

type BackLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & {
  href: string
}

export function BackLink({ href, onClick, ...props }: BackLinkProps) {
  const router = useRouter()

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event)
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    if (!canNavigateBack(window)) return
    event.preventDefault()
    router.back()
  }

  return <Link href={href} replace prefetch={false} onClick={handleClick} {...props} />
}
