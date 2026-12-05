import type { ReactNode } from 'react'
import { SheetSlot } from '#lib/components/SheetSlot'

export default function BrowseLayout({ children, sheet }: { children: ReactNode; sheet: ReactNode }) {
  return (
    <>
      {children}
      <SheetSlot>{sheet}</SheetSlot>
    </>
  )
}
