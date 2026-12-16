import { copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const source = 'node_modules/swagger-ui-dist'
const target = 'public/vendor/swagger-ui'
const files = ['swagger-ui.css', 'swagger-ui-bundle.js']

mkdirSync(target, { recursive: true })
for (const file of files) {
  copyFileSync(join(source, file), join(target, file))
}
