import { inArray } from 'drizzle-orm'
import { photos } from '../../database/schema'
import { useDB } from '../../utils/db'
import type { PhotoStatus } from '../../../shared/schemas/photo'

export type UploadLookupStatus = PhotoStatus | 'deleted'

/**
 * Consulta ligera de estado para que un navegador anónimo sincronice sus propios envíos
 * guardados en localStorage (quitar pines fantasma si fueron aprobados, rechazados o eliminados).
 * No devuelve metadatos ni imágenes, solo el estado de los IDs opacos solicitados.
 */
export default defineEventHandler(async (event) => {
  const rawIds = String(getQuery(event).ids ?? '')
  const ids = Array.from(
    new Set(
      rawIds
        .split(',')
        .map((id) => id.trim())
        .filter((id) => /^[A-Za-z0-9_-]{4,64}$/.test(id)),
    ),
  ).slice(0, 20)

  if (ids.length === 0) {
    return { statuses: {} as Record<string, UploadLookupStatus> }
  }

  const db = useDB(event)
  const rows = await db
    .select({
      id: photos.id,
      status: photos.status,
    })
    .from(photos)
    .where(inArray(photos.id, ids))

  const found = new Map<string, PhotoStatus>()
  for (const row of rows) {
    found.set(row.id, row.status)
  }

  const statuses: Record<string, UploadLookupStatus> = {}
  for (const id of ids) {
    statuses[id] = found.get(id) ?? 'deleted'
  }

  setHeader(event, 'Cache-Control', 'no-store')
  return { statuses }
})
