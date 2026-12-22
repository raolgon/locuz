import { and, asc, eq } from 'drizzle-orm'
import { locationSuggestions, photoHistory, photos } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { isLocationVoteResolved } from '../../../utils/history'
import type { PhotoHistoryEntry } from '../../../../shared/schemas/photo'

export default defineEventHandler(async (event) => {
  const photoId = getRouterParam(event, 'id')
  if (!photoId) {
    throw createError({ statusCode: 400, statusMessage: 'ID requerido' })
  }

  const db = useDB(event)
  const [photo] = await db
    .select({
      id: photos.id,
      creditName: photos.creditName,
      sourceName: photos.sourceName,
      createdAt: photos.createdAt,
      moderatedAt: photos.moderatedAt,
    })
    .from(photos)
    .where(and(eq(photos.id, photoId), eq(photos.status, 'approved')))
    .limit(1)

  if (!photo) {
    throw createError({ statusCode: 404, statusMessage: 'Foto no encontrada' })
  }

  const stored = await db
    .select({
      id: photoHistory.id,
      photoId: photoHistory.photoId,
      eventType: photoHistory.eventType,
      summary: photoHistory.summary,
      details: photoHistory.details,
      actorName: photoHistory.actorName,
      prevLat: photoHistory.prevLat,
      prevLng: photoHistory.prevLng,
      newLat: photoHistory.newLat,
      newLng: photoHistory.newLng,
      votesCount: photoHistory.votesCount,
      createdAt: photoHistory.createdAt,
    })
    .from(photoHistory)
    .where(eq(photoHistory.photoId, photoId))
    .orderBy(asc(photoHistory.createdAt))
    .limit(50)

  const events: PhotoHistoryEntry[] = [...stored]

  // Para fotos sembradas o creadas antes de `photo_history`, sintetizar hitos base sin duplicar
  const hasSubmitted = events.some((e) => e.eventType === 'submitted')
  const hasApproved = events.some((e) => e.eventType === 'approved')
  const hasLocationMoved = events.some((e) => e.eventType === 'location_moved')

  if (!hasLocationMoved) {
    const appliedSuggestions = await db
      .select()
      .from(locationSuggestions)
      .where(
        and(eq(locationSuggestions.photoId, photoId), eq(locationSuggestions.status, 'applied')),
      )
      .orderBy(asc(locationSuggestions.resolvedAt))

    for (const s of appliedSuggestions) {
      events.push({
        id: `synth-moved-${s.id}`,
        photoId: photo.id,
        eventType: 'location_moved',
        summary: 'Ubicación actualizada por votación comunitaria',
        details: s.reason,
        actorName: s.proposerName,
        prevLat: null,
        prevLng: null,
        newLat: s.proposedLat,
        newLng: s.proposedLng,
        votesCount: s.votesCount,
        createdAt: s.resolvedAt ?? s.createdAt,
      })
    }
  }

  if (!hasApproved && photo.moderatedAt) {
    events.unshift({
      id: `synth-approved-${photo.id}`,
      photoId: photo.id,
      eventType: 'approved',
      summary: 'Publicada en el mapa',
      details: photo.sourceName ? `Fuente registrada: ${photo.sourceName}` : null,
      actorName: 'Archivo Locuz',
      prevLat: null,
      prevLng: null,
      newLat: null,
      newLng: null,
      votesCount: null,
      createdAt: photo.moderatedAt,
    })
  }

  if (!hasSubmitted) {
    events.unshift({
      id: `synth-submitted-${photo.id}`,
      photoId: photo.id,
      eventType: 'submitted',
      summary: 'Incorporada al archivo',
      details: null,
      actorName: photo.creditName || 'Anónimo',
      prevLat: null,
      prevLng: null,
      newLat: null,
      newLng: null,
      votesCount: null,
      createdAt: photo.createdAt,
    })
  }

  events.sort((a, b) => a.createdAt - b.createdAt)
  const votingClosed = await isLocationVoteResolved(db, photoId)

  setHeader(event, 'Cache-Control', 'no-store')
  return {
    votingClosed,
    events,
  }
})
