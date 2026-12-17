'use client'

import { useEffect } from 'react'

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-lg font-medium text-zinc-200">Terjadi kesalahan</h1>
      <p className="max-w-sm text-sm text-zinc-500">Halaman gagal dimuat. Silakan coba lagi.</p>
      <button
        type="button"
        onClick={reset}
        className="gloss mt-2 inline-flex cursor-pointer items-center rounded-full bg-white/15 px-4 py-2 text-sm text-zinc-200 transition-colors hover:bg-white/25"
      >
        Coba lagi
      </button>
    </div>
  )
}
