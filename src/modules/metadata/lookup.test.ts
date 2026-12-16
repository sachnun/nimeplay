import { describe, expect, test } from 'vitest'
import { parseRelations } from '@/modules/metadata/lookup'

function media(edges: { relationType?: string | null; idMal?: number | null; type?: string | null }[]) {
  return {
    relations: {
      edges: edges.map(edge => ({
        relationType: edge.relationType,
        node: { idMal: edge.idMal ?? null, type: edge.type ?? 'ANIME' },
      })),
    },
  }
}

describe('parseRelations', () => {
  test('maps relation types and keeps one entry per anime', () => {
    expect(
      parseRelations(
        media([
          { relationType: 'SIDE_STORY', idMal: 3 },
          { relationType: 'PREQUEL', idMal: 1 },
          { relationType: 'SEQUEL', idMal: 2 },
          { relationType: 'OTHER', idMal: 1 },
        ]),
      ),
    ).toEqual([
      { malId: 1, relation: 'prequel' },
      { malId: 2, relation: 'sequel' },
      { malId: 3, relation: 'related' },
    ])
  })

  test('drops non-anime nodes and nodes without a MAL id', () => {
    expect(
      parseRelations(
        media([
          { relationType: 'ADAPTATION', idMal: 10, type: 'MANGA' },
          { relationType: 'SEQUEL', idMal: null },
          { relationType: 'SIDE_STORY', idMal: 11 },
        ]),
      ),
    ).toEqual([{ malId: 11, relation: 'related' }])
  })
})
