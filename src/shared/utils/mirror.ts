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

export function sourcePriority(name: string): number {
  const normalized = name.toLowerCase().trim()
  const groupIndex = SOURCE_PRIORITY_GROUPS.findIndex(group => group.some(source => normalized.includes(source)))
  return groupIndex === -1 ? SOURCE_PRIORITY_GROUPS.length : groupIndex
}
