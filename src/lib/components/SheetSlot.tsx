'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

const SHEET_PATH_RE = /^\/anime\/\d+\/?$/

export function SheetSlot({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  return SHEET_PATH_RE.test(pathname) ? children : null
}
