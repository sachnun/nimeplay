'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { SHEET_PATH_RE } from '#lib/navigation'

export function SheetSlot({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  return SHEET_PATH_RE.test(pathname) ? children : null
}
