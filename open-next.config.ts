import { defineCloudflareConfig } from '@opennextjs/cloudflare'
import type { CloudflareOverrides } from '@opennextjs/cloudflare/config'
import isrCache from './src/lib/server/utils/isr-cache'

export default defineCloudflareConfig({
  incrementalCache: isrCache as CloudflareOverrides['incrementalCache'],
})
