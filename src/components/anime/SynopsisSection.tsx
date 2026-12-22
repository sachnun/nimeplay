export function SynopsisSection({ synopsis }: { synopsis?: string }) {
  if (!synopsis?.trim()) return null

  return (
    <section>
      <div className="flex items-center gap-3 mb-3">
        <h2 className="section-heading [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
          Sinopsis
        </h2>
      </div>
      <div className="select-text cursor-text text-sm text-zinc-300 leading-relaxed whitespace-pre-line [text-shadow:0_1px_4px_rgba(0,0,0,0.6)]">
        {synopsis}
      </div>
    </section>
  )
}
