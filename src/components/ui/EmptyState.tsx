import { Rocket } from 'lucide-react'

export function EmptyState({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex items-center justify-center ${compact ? 'py-12' : 'min-h-[40vh] py-16'}`}>
      <Rocket
        className={`text-zinc-700 ${compact ? 'w-12 h-12' : 'w-20 h-20'}`}
        strokeWidth={1.5}
        aria-hidden="true"
      />
    </div>
  )
}
