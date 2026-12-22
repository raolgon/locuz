import { eq } from 'drizzle-orm'
import { photos } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { deletePhotoObjects, promotePendingPhotoObjects } from '../../../utils/r2'
import { resolveAdminMediaUrl } from '../../../utils/media'
import { recordPhotoHistory } from '../../../utils/history'
import { adminUpdatePhotoSchema } from '../../../../shared/schemas/photo'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'ID requerido' })
  }

  const body = await readBody(event).catch(() => null)
  const parsed = adminUpdatePhotoSchema.safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Datos inválidos',
      message: 'Revisa los campos enviados.',
      data: parsed.error.flatten().fieldErrors,
    })
  }

  const db = useDB(event)
  const [existing] = await db.select().from(photos).where(eq(photos.id, id)).limit(1)
  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'Foto no encontrada' })
  }

  const input = parsed.data
  const nowSec = Math.floor(Date.now() / 1000)

  let nextStatus = existing.status
  let nextImageKey = existing.imageKey
  let nextThumbKey = existing.thumbKey
  let nextModeratedAt = existing.moderatedAt
  let nextRejectionReason =
    input.rejectionReason !== undefined ? input.rejectionReason : existing.rejectionReason

  if (input.action === 'approve') {
    if (existing.status === 'rejected' && existing.imageKey.startsWith('pending/')) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Imagen eliminada',
        message: 'Esta foto ya fue rechazada y sus archivos temporales fueron borrados de R2.',
      })
    }
    const promoted = await promotePendingPhotoObjects(event, existing.imageKey, existing.thumbKey)
    nextImageKey = promoted.imageKey
    nextThumbKey = promoted.thumbKey
    nextStatus = 'approved'
    nextModeratedAt = nowSec
    nextRejectionReason = null
  } else if (input.action === 'reject') {
    // Borrar archivos pendientes de R2 para no acumular contenido rechazado
    await deletePhotoObjects(event, [existing.imageKey, existing.thumbKey])
    nextStatus = 'rejected'
    nextModeratedAt = nowSec
  }

  const updateValues = {
    title: input.title ?? existing.title,
    description: input.description !== undefined ? input.description : existing.description,
    category: input.category ?? existing.category,
    yearApprox: input.yearApprox ?? existing.yearApprox,
    datePrecision: input.datePrecision ?? existing.datePrecision,
    addressHint: input.addressHint !== undefined ? input.addressHint : existing.addressHint,
    countryCode: input.countryCode !== undefined ? input.countryCode : existing.countryCode,
    creditName: input.creditName !== undefined ? input.creditName : existing.creditName,
    lat: input.lat ?? existing.lat,
    lng: input.lng ?? existing.lng,
    locationPrecision: input.locationPrecision ?? existing.locationPrecision,
    locationNote: input.locationNote !== undefined ? input.locationNote : existing.locationNote,
    imageKey: nextImageKey,
    thumbKey: nextThumbKey,
    status: nextStatus,
    rejectionReason: nextRejectionReason,
    moderatedAt: nextModeratedAt,
  }

  await db.update(photos).set(updateValues).where(eq(photos.id, id))

  if (input.action === 'approve') {
    await recordPhotoHistory(db, {
      photoId: id,
      eventType: 'approved',
      summary: 'Aprobada y publicada en el mapa',
      actorName: 'Moderación',
      newLat: updateValues.lat,
      newLng: updateValues.lng,
      createdAt: nowSec,
    })
  } else if (input.action === 'save' && existing.status === 'approved') {
    const changedFields: string[] = []
    if (updateValues.title !== existing.title) changedFields.push('título')
    if (updateValues.yearApprox !== existing.yearApprox) changedFields.push('año')
    if (updateValues.category !== existing.category) changedFields.push('categoría')
    if (updateValues.description !== existing.description) changedFields.push('descripción')
    if (updateValues.addressHint !== existing.addressHint) changedFields.push('referencia')
    if (updateValues.locationPrecision !== existing.locationPrecision) changedFields.push('certeza')
    const movedCoords =
      Math.abs(updateValues.lat - existing.lat) > 0.00001 ||
      Math.abs(updateValues.lng - existing.lng) > 0.00001
    if (movedCoords) changedFields.push('coordenadas')

    if (changedFields.length > 0) {
      await recordPhotoHistory(db, {
        photoId: id,
        eventType: 'metadata_edited',
        summary: movedCoords
          ? 'Ubicación y ficha actualizadas por moderación'
          : 'Ficha actualizada por moderación',
        details: `Campos ajustados: ${changedFields.join(', ')}.`,
        actorName: 'Moderación',
        prevLat: movedCoords ? existing.lat : null,
        prevLng: movedCoords ? existing.lng : null,
        newLat: movedCoords ? updateValues.lat : null,
        newLng: movedCoords ? updateValues.lng : null,
        createdAt: nowSec,
      })
    }
  }

  return {
    id,
    ...updateValues,
    imageUrl: nextStatus === 'rejected' ? '' : resolveAdminMediaUrl(nextImageKey),
    thumbUrl: nextStatus === 'rejected' ? '' : resolveAdminMediaUrl(nextThumbKey),
  }
})
