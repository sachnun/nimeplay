const SOURCE_PRIORITY_GROUPS = [
  ['animeverse'],
  ['odcdn', 'arcg', 'archive'],
  ['filedon'],
  ['sokuja'],
  ['blogs', 'blogger'],
  ['nekoclouds', 'puterin', 'putarin'],
  ['vidhide', 'filelions'],
  ['odstream'],
  ['pixeldrain', 'pdrain', 'odcloud'],
  ['ondesuhd', 'desudesuhd', 'otakustream', 'moedesuhd', 'ondesu', 'updesu', 'desustream', 'otakuwatch'],
  ['desudrive'],
  ['moeplay', 'yourupload', 'yuplod', 'mp4upload', 'mp4load'],
  ['mega'],
  ['rapsodi', 'apollo', 'hydrax'],
]

const QUALITY_ORDER = ['1080p', '720p', '480p', '360p']

export function sourcePriority(name: string): number {
  const normalized = name.toLowerCase().trim()
  const groupIndex = SOURCE_PRIORITY_GROUPS.findIndex(group => group.some(source => normalized.includes(source)))
  return groupIndex === -1 ? SOURCE_PRIORITY_GROUPS.length : groupIndex
}

export function qualityRank(quality: string): number {
  const index = QUALITY_ORDER.indexOf(quality)
  return index === -1 ? 99 : index
}
