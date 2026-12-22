import { and, eq } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { locationSuggestions, photoHistory } from '../database/schema'
import type { useDB } from './db'
import type { PhotoHistoryEventType } from '../../shared/schemas/photo'

type DB = ReturnType<typeof useDB>

export async function recordPhotoHistory(
  db: DB,
  params: {
    photoId: string
    eventType: PhotoHistoryEventType
    summary: string
    details?: string | null
    actorName?: string | null
    prevLat?: number | null
    prevLng?: number | null
    newLat?: number | null
    newLng?: number | null
    votesCount?: number | null
    createdAt?: number
  },
): Promise<void> {
  await db.insert(photoHistory).values({
    id: nanoid(12),
    photoId: params.photoId,
    eventType: params.eventType,
    summary: params.summary,
    details: params.details ?? null,
    actorName: params.actorName ?? null,
    prevLat: params.prevLat ?? null,
    prevLng: params.prevLng ?? null,
    newLat: params.newLat ?? null,
    newLng: params.newLng ?? null,
    votesCount: params.votesCount ?? null,
    createdAt: params.createdAt ?? Math.floor(Date.now() / 1000),
  })
}

/**
 * Devuelve `true` cuando la fotografía ya tuvo una votación comunitaria de ubicación resuelta/aplicada.
 */
export async function isLocationVoteResolved(db: DB, photoId: string): Promise<boolean> {
  const [applied] = await db
    .select({ id: locationSuggestions.id })
    .from(locationSuggestions)
    .where(and(eq(locationSuggestions.photoId, photoId), eq(locationSuggestions.status, 'applied')))
    .limit(1)

  if (applied) return true

  const [movedEvent] = await db
    .select({ id: photoHistory.id })
    .from(photoHistory)
    .where(and(eq(photoHistory.photoId, photoId), eq(photoHistory.eventType, 'location_moved')))
    .limit(1)

  return Boolean(movedEvent)
}
