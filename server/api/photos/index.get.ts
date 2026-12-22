import { and, between, desc, eq, gte, lte, type SQL } from 'drizzle-orm'
import { photos } from '../../database/schema'
import { useDB } from '../../utils/db'
import { resolvePublicMediaUrl } from '../../utils/media'
import { photosQuerySchema } from '../../../shared/schemas/photo'

export default defineEventHandler(async (event) => {
  const rawQuery = getQuery(event)
  const parsed = photosQuerySchema.safeParse(rawQuery)

  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Parámetros de consulta inválidos',
      data: parsed.error.flatten(),
    })
  }

  const { bbox, yearFrom, yearTo, category } = parsed.data
  const conditions: SQL[] = [eq(photos.status, 'approved')]

  if (bbox) {
    const [minLng, minLat, maxLng, maxLat] = bbox.split(',').map(Number)
    if (
      minLng !== undefined &&
      minLat !== undefined &&
      maxLng !== undefined &&
      maxLat !== undefined &&
      minLat <= maxLat &&
      minLng <= maxLng
    ) {
      conditions.push(between(photos.lat, minLat, maxLat))
      conditions.push(between(photos.lng, minLng, maxLng))
    }
  }

  if (yearFrom !== undefined) {
    conditions.push(gte(photos.yearApprox, yearFrom))
  }
  if (yearTo !== undefined) {
    conditions.push(lte(photos.yearApprox, yearTo))
  }
  if (category) {
    conditions.push(eq(photos.category, category))
  }

  const mediaBaseUrl = String(useRuntimeConfig(event).public.mediaBaseUrl ?? '')
  const db = useDB(event)
  const rows = await db
    .select({
      id: photos.id,
      title: photos.title,
      category: photos.category,
      yearApprox: photos.yearApprox,
      yearEnd: photos.yearEnd,
      datePrecision: photos.datePrecision,
      lat: photos.lat,
      lng: photos.lng,
      locationPrecision: photos.locationPrecision,
      addressHint: photos.addressHint,
      thumbKey: photos.thumbKey,
    })
    .from(photos)
    .where(and(...conditions))
    .orderBy(desc(photos.yearApprox))
    .limit(500)

  return {
    type: 'FeatureCollection' as const,
    features: rows.map((row) => ({
      type: 'Feature' as const,
      id: row.id,
      geometry: {
        type: 'Point' as const,
        coordinates: [row.lng, row.lat] as [number, number],
      },
      properties: {
        id: row.id,
        title: row.title,
        category: row.category,
        yearApprox: row.yearApprox,
        yearEnd: row.yearEnd,
        datePrecision: row.datePrecision,
        locationPrecision: row.locationPrecision,
        addressHint: row.addressHint,
        thumbUrl: resolvePublicMediaUrl(row.thumbKey, mediaBaseUrl),
      },
    })),
  }
})
