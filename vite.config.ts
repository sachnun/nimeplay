import { defineConfig } from 'vite'
import vinext from 'vinext'
import { cloudflare } from '@cloudflare/vite-plugin'
import { workersCacheCdnAdapter } from '@vinext/cloudflare/cache/workers-cache-cdn-adapter'
import { SUPABASE_AUTH_COOKIE_NAME } from './src/shared/supabase.ts'

const securityHeaders = [
  { key: 'x-content-type-options', value: 'nosniff' },
  { key: 'x-frame-options', value: 'DENY' },
  { key: 'permissions-policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'strict-transport-security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' },
]

const streamHeaders = [{ key: 'referrer-policy', value: 'no-referrer' }]
const pageHeaders = [{ key: 'cache-control', value: 'public, s-maxage=300, stale-while-revalidate=86400' }]
const privateHeaders = [{ key: 'cache-control', value: 'private, no-store' }]
const pagePaths = ['/', '/anime/:path*', '/for-you', '/:genreSlug']
const sessionCookies = [
  SUPABASE_AUTH_COOKIE_NAME,
  ...Array.from({ length: 4 }, (_, index) => `${SUPABASE_AUTH_COOKIE_NAME}.${index}`),
]

const nextConfig = {
  images: { unoptimized: true },
  htmlLimitedBots: /.*/,
  serverExternalPackages: ['cheerio', 'google-translate-api-x'],
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/media/stream/:path*', headers: streamHeaders },
      ...pagePaths.map(source => ({ source, headers: pageHeaders })),
      ...sessionCookies.flatMap(key =>
        pagePaths.map(source => ({ source, has: [{ type: 'cookie' as const, key }], headers: privateHeaders })),
      ),
      { source: '/history', headers: privateHeaders },
      { source: '/auth/:path*', headers: privateHeaders },
    ]
  },
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    vinext({ nextConfig, cache: { cdn: workersCacheCdnAdapter() } }),
    cloudflare({
      viteEnvironment: {
        name: 'rsc',
        childEnvironments: ['ssr'],
      },
    }),
  ],
})
