import { and, eq } from 'drizzle-orm'
import { photos } from '../../database/schema'
import { useDB } from '../../utils/db'
import { resolvePublicMediaUrl } from '../../utils/media'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'ID requerido' })
  }

  const db = useDB(event)
  const [photo] = await db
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
      creditName: photos.creditName,
      license: photos.license,
      sourceName: photos.sourceName,
      sourceUrl: photos.sourceUrl,
      imageKey: photos.imageKey,
      thumbKey: photos.thumbKey,
      width: photos.width,
      height: photos.height,
      createdAt: photos.createdAt,
    })
    .from(photos)
    .where(and(eq(photos.id, id), eq(photos.status, 'approved')))
    .limit(1)

  if (!photo) {
    throw createError({ statusCode: 404, statusMessage: 'Foto no encontrada' })
  }

  const mediaBaseUrl = String(useRuntimeConfig(event).public.mediaBaseUrl ?? '')
  return {
    ...photo,
    imageUrl: resolvePublicMediaUrl(photo.imageKey, mediaBaseUrl),
    thumbUrl: resolvePublicMediaUrl(photo.thumbKey, mediaBaseUrl),
  }
})
