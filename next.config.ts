import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare'
import type { NextConfig } from 'next'

initOpenNextCloudflareForDev()

const nextConfig: NextConfig = {
  experimental: {
    dynamicOnHover: true,
    staleTimes: { dynamic: 300, static: 300 },
  },
  images: { unoptimized: true },
  serverExternalPackages: ['aws4fetch', 'cheerio', 'google-translate-api-x'],
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
