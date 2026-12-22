import { and, eq, ne } from 'drizzle-orm'
import { locationSuggestions, photos } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { recordPhotoHistory } from '../../../utils/history'
import { adminUpdateSuggestionSchema } from '../../../../shared/schemas/photo'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'ID requerido' })
  }

  const body = await readBody(event).catch(() => null)
  const parsed = adminUpdateSuggestionSchema.safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Acción inválida',
      message: 'Indica una acción válida (apply, dismiss o reopen).',
    })
  }

  const db = useDB(event)
  const [suggestion] = await db
    .select()
    .from(locationSuggestions)
    .where(eq(locationSuggestions.id, id))
    .limit(1)

  if (!suggestion) {
    throw createError({ statusCode: 404, statusMessage: 'Propuesta no encontrada' })
  }

  const nowSec = Math.floor(Date.now() / 1000)

  if (parsed.data.action === 'apply') {
    const [photo] = await db
      .select({
        id: photos.id,
        lat: photos.lat,
        lng: photos.lng,
        addressHint: photos.addressHint,
      })
      .from(photos)
      .where(eq(photos.id, suggestion.photoId))
      .limit(1)

    if (!photo) {
      throw createError({ statusCode: 404, statusMessage: 'Foto asociada no encontrada' })
    }

    const nextPrecision = parsed.data.nextLocationPrecision ?? 'exact'
    const creditSuffix = suggestion.proposerName ? ` (${suggestion.proposerName})` : ''
    const nextNote = `Ubicación actualizada por propuesta comunitaria${creditSuffix}: ${suggestion.reason}`

    await db
      .update(photos)
      .set({
        lat: suggestion.proposedLat,
        lng: suggestion.proposedLng,
        locationPrecision: nextPrecision,
        locationNote: nextNote,
        addressHint: suggestion.proposedAddressHint ?? photo.addressHint,
      })
      .where(eq(photos.id, suggestion.photoId))

    await db
      .update(locationSuggestions)
      .set({ status: 'applied', resolvedAt: nowSec })
      .where(eq(locationSuggestions.id, id))

    await recordPhotoHistory(db, {
      photoId: suggestion.photoId,
      eventType: 'location_moved',
      summary: 'Ubicación actualizada por votación comunitaria',
      details: suggestion.reason,
      actorName: suggestion.proposerName,
      prevLat: photo.lat,
      prevLng: photo.lng,
      newLat: suggestion.proposedLat,
      newLng: suggestion.proposedLng,
      votesCount: suggestion.votesCount,
      createdAt: nowSec,
    })

    // Descartar otras propuestas abiertas de la misma foto para evitar duplicados obsoletos
    await db
      .update(locationSuggestions)
      .set({ status: 'dismissed', resolvedAt: nowSec })
      .where(
        and(
          eq(locationSuggestions.photoId, suggestion.photoId),
          eq(locationSuggestions.status, 'open'),
          ne(locationSuggestions.id, id),
        ),
      )

    return { ok: true, id, status: 'applied' as const, photoId: suggestion.photoId }
  }

  if (parsed.data.action === 'dismiss') {
    await db
      .update(locationSuggestions)
      .set({ status: 'dismissed', resolvedAt: nowSec })
      .where(eq(locationSuggestions.id, id))
    return { ok: true, id, status: 'dismissed' as const }
  }

  await db
    .update(locationSuggestions)
    .set({ status: 'open', resolvedAt: null })
    .where(eq(locationSuggestions.id, id))
  return { ok: true, id, status: 'open' as const }
})
