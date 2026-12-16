import { SITE_NAME } from '@/shared/site'

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })

const json = (schema: unknown) => ({ 'application/json': { schema } })

const error = (description: string) => ({ description })

const pageOf = (item: unknown) => ({
  type: 'object',
  required: ['data', 'page', 'totalPages'],
  properties: {
    data: { type: 'array', items: item },
    page: { type: 'integer', example: 1 },
    totalPages: { type: 'integer', example: 12 },
  },
})

const thumbnail = { type: 'string', format: 'uri-reference', example: '/media/posters/52991.webp' }

const components = {
  parameters: {
    page: {
      name: 'page',
      in: 'query',
      required: false,
      schema: { type: 'integer', minimum: 1, default: 1 },
      description: 'Page number',
    },
    malId: {
      name: 'malId',
      in: 'path',
      required: true,
      schema: { type: 'integer', minimum: 1 },
      description: 'MyAnimeList ID',
      example: 52991,
    },
    episode: {
      name: 'episode',
      in: 'path',
      required: true,
      schema: { type: 'integer', minimum: 0 },
      description: 'Episode number',
      example: 1,
    },
  },
  schemas: {
    Genre: {
      type: 'object',
      required: ['name', 'slug'],
      properties: {
        name: { type: 'string', example: 'Action' },
        slug: { type: 'string', example: 'action' },
      },
    },
    AnimeCard: {
      type: 'object',
      required: ['malId', 'title', 'thumbnail', 'episode', 'day', 'date'],
      properties: {
        malId: { type: 'integer', example: 52991 },
        title: { type: 'string', example: 'Sousou no Frieren' },
        thumbnail,
        episode: { type: 'string', example: 'Episode 28' },
        day: { type: 'string', example: 'Minggu' },
        date: { type: 'string', example: 'Fall 2023' },
        rating: { type: 'string', example: '9.3' },
      },
    },
    SearchResult: {
      type: 'object',
      required: ['malId', 'title', 'thumbnail', 'genres', 'status', 'rating'],
      properties: {
        malId: { type: 'integer', example: 52991 },
        title: { type: 'string', example: 'Sousou no Frieren' },
        thumbnail,
        genres: { type: 'string', example: 'Adventure, Drama, Fantasy' },
        status: { type: 'string', enum: ['ONGOING', 'COMPLETED'], example: 'COMPLETED' },
        rating: { type: 'string', example: '9.3' },
      },
    },
    GenreAnimeCard: {
      type: 'object',
      required: ['malId', 'title', 'thumbnail', 'episodes', 'rating', 'genres', 'date'],
      properties: {
        malId: { type: 'integer', example: 52991 },
        title: { type: 'string', example: 'Sousou no Frieren' },
        thumbnail,
        episodes: { type: 'string', example: '28 Eps' },
        rating: { type: 'string', example: '9.3' },
        genres: { type: 'string', example: 'Adventure, Drama, Fantasy' },
        date: { type: 'string', example: 'Fall 2023' },
      },
    },
    Character: {
      type: 'object',
      required: ['name', 'imageUrl', 'role'],
      properties: {
        name: { type: 'string', example: 'Frieren' },
        imageUrl: thumbnail,
        role: { type: 'string', enum: ['Main', 'Supporting'], example: 'Main' },
        voiceActor: {
          type: 'object',
          required: ['name', 'imageUrl'],
          properties: {
            name: { type: 'string', example: 'Atsumi Tanezaki' },
            imageUrl: thumbnail,
          },
        },
      },
    },
    Relation: {
      type: 'object',
      required: ['malId', 'title', 'thumbnail', 'relation', 'season', 'episodeCount'],
      properties: {
        malId: { type: 'integer', example: 52991 },
        title: { type: 'string', example: 'Sousou no Frieren' },
        thumbnail,
        relation: { type: 'string', enum: ['prequel', 'sequel', 'related', 'recommendation'], example: 'sequel' },
        season: { type: 'string', example: 'Fall 2023' },
        episodeCount: { type: 'integer', example: 28 },
      },
    },
    AnimeDetail: {
      type: 'object',
      required: [
        'malId',
        'title',
        'japanese',
        'score',
        'producer',
        'type',
        'status',
        'totalEpisode',
        'duration',
        'releaseDate',
        'studio',
        'season',
        'genres',
        'thumbnail',
        'synopsis',
        'episodes',
        'characters',
        'relations',
      ],
      properties: {
        malId: { type: 'integer', example: 52991 },
        title: { type: 'string', example: 'Sousou no Frieren' },
        japanese: { type: 'string', example: '' },
        score: { type: 'string', example: '9.3' },
        producer: { type: 'string', example: '' },
        type: { type: 'string', example: 'TV' },
        status: { type: 'string', enum: ['Ongoing', 'Completed'], example: 'Completed' },
        totalEpisode: { type: 'string', example: '28' },
        duration: { type: 'string', example: '' },
        releaseDate: { type: 'string', example: '' },
        studio: { type: 'string', example: 'Madhouse' },
        season: { type: 'string', example: 'Fall 2023' },
        genres: { type: 'array', items: ref('Genre') },
        thumbnail,
        synopsis: { type: 'string', example: 'An elf mage reflects on her journey with her human companions.' },
        episodes: {
          type: 'array',
          items: {
            type: 'object',
            required: ['number', 'date'],
            properties: {
              number: { type: 'integer', example: 1 },
              date: { type: 'string', example: '2023-09-29' },
            },
          },
        },
        characters: { type: 'array', items: ref('Character') },
        relations: { type: 'array', items: ref('Relation') },
      },
    },
    Stream: {
      type: 'object',
      required: ['playUrl', 'kind', 'quality'],
      properties: {
        playUrl: { type: 'string', format: 'uri-reference', example: '/api/stream/abc123/index.m3u8' },
        kind: { type: 'string', enum: ['hls', 'file'], example: 'hls' },
        quality: { type: 'string', example: '720p' },
      },
    },
    EpisodeResponse: {
      type: 'object',
      required: ['anime', 'episodeNumber', 'title', 'episodes', 'qualities', 'stream'],
      properties: {
        anime: {
          type: 'object',
          required: ['malId', 'title', 'thumbnail'],
          properties: {
            malId: { type: 'integer', example: 52991 },
            title: { type: 'string', example: 'Sousou no Frieren' },
            thumbnail,
          },
        },
        episodeNumber: { type: 'integer', example: 1 },
        title: { type: 'string', example: 'Sousou no Frieren Episode 1' },
        episodes: { type: 'array', items: { type: 'integer' }, example: [1, 2, 3] },
        qualities: { type: 'array', items: { type: 'string' }, example: ['1080p', '720p', '480p'] },
        stream: {
          description: 'Null when stream=0 or no mirror resolves',
          allOf: [ref('Stream')],
          nullable: true,
        },
      },
    },
    SkipTimes: {
      type: 'object',
      required: ['found', 'results'],
      properties: {
        found: { type: 'boolean', example: true },
        results: {
          type: 'array',
          items: {
            type: 'object',
            required: ['interval', 'skipType', 'skipId', 'episodeLength'],
            properties: {
              interval: {
                type: 'object',
                required: ['startTime', 'endTime'],
                properties: {
                  startTime: { type: 'number', example: 310.571 },
                  endTime: { type: 'number', example: 400.571 },
                },
              },
              skipType: { type: 'string', enum: ['op', 'ed', 'mixed-op', 'mixed-ed', 'recap'], example: 'op' },
              skipId: { type: 'string', example: 'd4f34b6d-0547-4438-ac93-b25b577eddd5' },
              episodeLength: { type: 'number', example: 1443.984 },
            },
          },
        },
      },
    },
  },
}

export const openApiDocument = {
  openapi: '3.0.3',
  info: { title: `${SITE_NAME} API`, version: '1.0.0' },
  tags: [{ name: 'Anime' }, { name: 'Genre' }],
  components,
  paths: {
    '/api/v1/anime': {
      get: {
        tags: ['Anime'],
        summary: 'List or search anime',
        description: 'Paginated catalog list, or search results when q is set.',
        parameters: [
          {
            name: 'type',
            in: 'query',
            schema: { type: 'string', enum: ['ongoing', 'completed'], default: 'ongoing' },
            description: 'Catalog type',
          },
          {
            name: 'q',
            in: 'query',
            schema: { type: 'string' },
            description: 'Search titles, alternate titles, studio, genres, characters and synopsis',
            example: 'frieren',
          },
          {
            name: 'genre',
            in: 'query',
            schema: { type: 'string' },
            description: 'Genre slug that ranks matches first when q is set',
            example: 'action',
          },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': {
            description: 'Anime page, or search results when q is set',
            content: json({
              type: 'object',
              required: ['data', 'page', 'totalPages'],
              properties: {
                data: { type: 'array', items: { oneOf: [ref('AnimeCard'), ref('SearchResult')] } },
                page: { type: 'integer', example: 1 },
                totalPages: { type: 'integer', example: 12 },
              },
            }),
          },
        },
      },
    },
    '/api/v1/anime/{malId}': {
      get: {
        tags: ['Anime'],
        summary: 'Get anime detail',
        description: 'Anime detail with episodes and characters.',
        parameters: [{ $ref: '#/components/parameters/malId' }],
        responses: {
          '200': { description: 'Anime detail', content: json(ref('AnimeDetail')) },
          '400': error('Invalid MAL id'),
          '404': error('Anime not found'),
        },
      },
    },
    '/api/v1/anime/{malId}/{episode}': {
      get: {
        tags: ['Anime'],
        summary: 'Watch episode',
        description: 'Resolve an episode to a playable stream, defaulting to the best quality.',
        parameters: [
          { $ref: '#/components/parameters/malId' },
          { $ref: '#/components/parameters/episode' },
          {
            name: 'quality',
            in: 'query',
            schema: { type: 'string' },
            description: 'Preferred quality',
            example: '720p',
          },
          {
            name: 'stream',
            in: 'query',
            schema: { type: 'string', enum: ['1', '0'], default: '1' },
            description: 'Set to 0 to skip resolving a stream',
          },
        ],
        responses: {
          '200': { description: 'Episode with stream', content: json(ref('EpisodeResponse')) },
          '400': error('Invalid MAL id or episode number'),
          '404': error('Episode not found'),
        },
      },
    },
    '/api/v1/genres': {
      get: {
        tags: ['Genre'],
        summary: 'List genres',
        responses: {
          '200': {
            description: 'Genre list',
            content: json({
              type: 'object',
              required: ['data'],
              properties: { data: { type: 'array', items: ref('Genre') } },
            }),
          },
        },
      },
    },
    '/api/v1/genre/{slug}': {
      get: {
        tags: ['Genre'],
        summary: 'List anime by genre',
        parameters: [
          {
            name: 'slug',
            in: 'path',
            required: true,
            schema: { type: 'string' },
            description: 'Genre slug, see GET /api/v1/genres',
            example: 'action',
          },
          { $ref: '#/components/parameters/page' },
        ],
        responses: {
          '200': { description: 'Anime page for the genre', content: json(pageOf(ref('GenreAnimeCard'))) },
          '404': error('Genre not found'),
        },
      },
    },
    '/api/v1/skip': {
      post: {
        tags: ['Anime'],
        summary: 'Episode skip times',
        description: 'Opening, ending and recap intervals from AniSkip; found=false when none exist.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['malId', 'episode', 'episodeLength'],
                properties: {
                  malId: { type: 'integer', example: 52991 },
                  episode: { type: 'integer', minimum: 1, example: 1 },
                  episodeLength: { type: 'number', example: 1440, description: 'Episode duration in seconds' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Skip times, empty when none are found', content: json(ref('SkipTimes')) },
          '400': error('Invalid malId, episode or episodeLength'),
        },
      },
    },
  },
}
