import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-5xl font-semibold tracking-tight text-zinc-100">404</p>
      <h1 className="text-lg font-medium text-zinc-200">Halaman tidak ditemukan</h1>
      <p className="max-w-sm text-sm text-zinc-500">Halaman yang kamu cari tidak tersedia atau sudah dipindahkan.</p>
      <Link
        href="/"
        className="gloss mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-4 py-2 text-sm text-zinc-200 transition-colors hover:bg-white/25"
      >
        <ChevronLeft className="h-4 w-4" />
        Kembali ke beranda
      </Link>
    </div>
  )
}
