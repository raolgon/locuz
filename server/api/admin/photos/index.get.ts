import { asc, desc, eq, sql } from 'drizzle-orm'
import { photos } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { resolveAdminMediaUrl } from '../../../utils/media'
import { PHOTO_STATUSES, type PhotoStatus } from '../../../../shared/schemas/photo'

export default defineEventHandler(async (event) => {
  const rawStatus = String(getQuery(event).status ?? 'pending')
  const status: PhotoStatus = (PHOTO_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as PhotoStatus)
    : 'pending'

  const db = useDB(event)

  // Pendientes: más antiguas primero (cola FIFO). Aprobadas/rechazadas: más recientes primero.
  const rows = await db
    .select({
      id: photos.id,
      title: photos.title,
      description: photos.description,
      category: photos.category,
      yearApprox: photos.yearApprox,
      yearEnd: photos.yearEnd,
      datePrecision: photos.datePrecision,
      lat: photos.lat,
      lng: photos.lng,
      locationPrecision: photos.locationPrecision,
      locationNote: photos.locationNote,
      addressHint: photos.addressHint,
      countryCode: photos.countryCode,
      creditName: photos.creditName,
      license: photos.license,
      sourceName: photos.sourceName,
      sourceUrl: photos.sourceUrl,
      imageKey: photos.imageKey,
      thumbKey: photos.thumbKey,
      width: photos.width,
      height: photos.height,
      status: photos.status,
      rejectionReason: photos.rejectionReason,
      createdAt: photos.createdAt,
      moderatedAt: photos.moderatedAt,
    })
    .from(photos)
    .where(eq(photos.status, status))
    .orderBy(status === 'pending' ? asc(photos.createdAt) : desc(photos.moderatedAt), desc(photos.createdAt))
    .limit(100)

  const countRows = await db
    .select({
      status: photos.status,
      count: sql<number>`count(*)`,
    })
    .from(photos)
    .groupBy(photos.status)

  const counts = {
    pending: 0,
    approved: 0,
    rejected: 0,
  }
  for (const row of countRows) {
    if (row.status in counts) {
      counts[row.status] = Number(row.count)
    }
  }

  return {
    status,
    counts,
    items: rows.map((row) => ({
      ...row,
      imageUrl: resolveAdminMediaUrl(row.imageKey),
      thumbUrl: resolveAdminMediaUrl(row.thumbKey),
    })),
  }
})
