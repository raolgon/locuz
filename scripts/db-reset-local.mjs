import { existsSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const d1StateDir = resolve('.wrangler/state/v3/d1')

if (existsSync(d1StateDir)) {
  rmSync(d1StateDir, { recursive: true, force: true })
  console.log('Base de datos SQLite local eliminada:', d1StateDir)
} else {
  console.log('No había estado local previo de D1 en:', d1StateDir)
}
