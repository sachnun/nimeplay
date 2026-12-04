import Image from 'next/image'
import type { AnimeCharacter } from '#lib/shared/types'

export function CharacterList({ characters }: { characters?: AnimeCharacter[] }) {
  if (!characters || characters.length === 0) return null

  return (
    <section className="@container">
      <h2 className="section-heading mb-3">Characters</h2>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:gap-x-4 @[420px]:[grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
        {characters.map(char => (
          <div key={char.name} className="flex items-center gap-2 sm:gap-2.5 min-w-0 rounded-lg px-1.5 py-1 -mx-1.5">
            {char.imageUrl ? (
              <Image
                src={char.imageUrl}
                alt={char.name}
                width={40}
                height={40}
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover flex-shrink-0"
              />
            ) : (
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-zinc-800 flex-shrink-0" />
            )}
            <div className="min-w-0">
              <span
                className={`text-[13px] leading-snug text-zinc-200 truncate block tracking-[-0.006em] ${char.role === 'Main' ? 'font-semibold' : 'font-medium'}`}
              >
                {char.name}
              </span>
              {char.voiceActor ? (
                <span className="text-[11px] leading-snug text-zinc-500 truncate block">CV: {char.voiceActor.name}</span>
              ) : (
                <span className={`text-[11px] leading-snug ${char.role === 'Main' ? 'text-white' : 'text-zinc-500'}`}>
                  {char.role}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
