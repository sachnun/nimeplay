import type { Metadata } from 'next'
import { HistoryView } from '@/components/browse/HistoryView'

export const metadata: Metadata = { title: 'History', robots: { index: false, follow: true } }

export default function HistoryPage() {
  return <HistoryView />
}
