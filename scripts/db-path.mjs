import { existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const baseDir = resolve('.wrangler/state/v3/d1/miniflare-D1DatabaseObject')

if (!existsSync(baseDir)) {
  console.error('Aún no existe la base SQLite local. Ejecuta primero: npm run db:migrate:local')
  process.exit(1)
}

const files = readdirSync(baseDir).filter(
  (file) => file.endsWith('.sqlite') && file !== 'metadata.sqlite',
)

if (files.length === 0) {
  console.error('No se encontró ningún archivo .sqlite en:', baseDir)
  process.exit(1)
}

for (const file of files) {
  console.log(join(baseDir, file))
}
