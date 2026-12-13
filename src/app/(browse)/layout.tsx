import type { ReactNode } from 'react'
import { SheetSlot } from '@/components/ui/SheetSlot'

export default function BrowseLayout({ children, sheet }: { children: ReactNode; sheet: ReactNode }) {
  return (
    <>
      {children}
      <SheetSlot>{sheet}</SheetSlot>
    </>
  )
}
