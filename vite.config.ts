import { defineConfig } from 'vite'
import vinext from 'vinext'
import { cloudflare } from '@cloudflare/vite-plugin'

const corsHeaders = [
  { key: 'access-control-allow-origin', value: '*' },
  { key: 'access-control-allow-methods', value: 'GET, POST, OPTIONS' },
  { key: 'access-control-allow-headers', value: 'Content-Type' },
  { key: 'access-control-max-age', value: '86400' },
]

const securityHeaders = [
  { key: 'x-content-type-options', value: 'nosniff' },
  { key: 'x-frame-options', value: 'DENY' },
  { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' },
  { key: 'permissions-policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'strict-transport-security', value: 'max-age=31536000; includeSubDomains' },
]

const mediaHeaders = [{ key: 'cache-control', value: 'public, max-age=31536000, immutable' }]
const apiHeaders = [{ key: 'cache-control', value: 'private, no-store' }]

const nextConfig = {
  images: { unoptimized: true },
  serverExternalPackages: ['aws4fetch', 'cheerio', 'google-translate-api-x'],
  async headers() {
    const cors = ['/api/:path*', '/openapi.json', '/docs']
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/media/:path*', headers: mediaHeaders },
      { source: '/api/:path*', headers: apiHeaders },
      ...cors.map(source => ({ source, headers: corsHeaders })),
    ]
  },
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  server: { cors: true },
  plugins: [
    vinext({ nextConfig }),
    cloudflare({
      viteEnvironment: {
        name: 'rsc',
        childEnvironments: ['ssr'],
      },
    }),
  ],
})
