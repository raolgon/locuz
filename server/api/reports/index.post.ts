import { and, eq } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { photos, reports } from '../../database/schema'
import { useDB } from '../../utils/db'
import { enforceRateLimit, getClientIp, hashIp } from '../../utils/rate-limit'
import { createReportSchema } from '../../../shared/schemas/photo'

const REPORT_RATE_LIMITS = [{ limit: 10, windowSeconds: 3600, label: 'hora' }]

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const clientIp = getClientIp(event)
  const ipHash = await hashIp(clientIp, String(config.ipHashSalt || 'locuz-dev'))

  await enforceRateLimit(event, {
    scope: 'photo-report',
    identifierHash: ipHash,
    windows: REPORT_RATE_LIMITS,
  })

  const body = await readBody(event).catch(() => null)
  const parsed = createReportSchema.safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Datos inválidos',
      message: 'Selecciona un motivo válido para el reporte.',
      data: parsed.error.flatten().fieldErrors,
    })
  }

  const db = useDB(event)
  const [targetPhoto] = await db
    .select({ id: photos.id })
    .from(photos)
    .where(and(eq(photos.id, parsed.data.photoId), eq(photos.status, 'approved')))
    .limit(1)

  if (!targetPhoto) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Foto no encontrada',
      message: 'La fotografía que intentas reportar no existe o ya no está publicada.',
    })
  }

  const id = nanoid(12)
  const createdAt = Math.floor(Date.now() / 1000)

  await db.insert(reports).values({
    id,
    photoId: parsed.data.photoId,
    reason: parsed.data.reason,
    details: parsed.data.details,
    reporterIpHash: ipHash,
    status: 'open',
    createdAt,
  })

  setResponseStatus(event, 201)
  return {
    id,
    status: 'open' as const,
    message: 'Reporte enviado. Gracias por ayudarnos a cuidar el archivo.',
  }
})
