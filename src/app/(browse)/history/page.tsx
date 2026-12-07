import type { Metadata } from 'next'
import { HistoryView } from '#lib/components/HistoryView'

export const metadata: Metadata = { title: 'History', robots: { index: false, follow: true } }

export default function HistoryPage() {
  return <HistoryView />
}
