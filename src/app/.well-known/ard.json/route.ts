import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/shared/site'

const manifest = {
  specVersion: '1.0',
  host: {
    displayName: SITE_NAME,
    identifier: SITE_URL,
  },
  entries: [
    {
      '@context': 'https://agenticresourcediscovery.org/context/v1',
      identifier: 'urn:air:nimeplay.web.id:catalog',
      displayName: `${SITE_NAME} catalog`,
      type: 'application/agent-skills+md',
      url: `${SITE_URL}/llms.txt`,
      description: SITE_DESCRIPTION,
      tags: ['anime', 'catalog', 'streaming'],
      capabilities: ['AnimeCatalog'],
      representativeQueries: [
        'find anime by genre',
        'look up an anime series and its episodes',
        'stream an anime episode without ads or popups',
      ],
    },
  ],
}

export function GET(): Response {
  return Response.json(manifest, {
    headers: { 'Cache-Control': 'public, s-maxage=3600' },
  })
}
