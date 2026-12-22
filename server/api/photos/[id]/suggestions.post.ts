import { and, eq, inArray, sql } from 'drizzle-orm'
import { nanoid } from 'nanoid'
import { locationSuggestions, locationSuggestionVotes, photos } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { enforceRateLimit, getClientIp, hashIp } from '../../../utils/rate-limit'
import { isLocationVoteResolved } from '../../../utils/history'
import { createLocationSuggestionSchema, haversineMeters } from '../../../../shared/schemas/photo'

const SUGGESTION_RATE_LIMITS = [{ limit: 8, windowSeconds: 3600, label: 'hora' }]

export default defineEventHandler(async (event) => {
  const photoId = getRouterParam(event, 'id')
  if (!photoId) {
    throw createError({ statusCode: 400, statusMessage: 'ID requerido' })
  }

  const config = useRuntimeConfig(event)
  const ipHash = await hashIp(getClientIp(event), String(config.ipHashSalt || 'locuz-dev'))

  await enforceRateLimit(event, {
    scope: 'location-suggestion',
    identifierHash: ipHash,
    windows: SUGGESTION_RATE_LIMITS,
  })

  const body = await readBody(event).catch(() => null)
  const parsed = createLocationSuggestionSchema.safeParse(body)
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Datos inválidos',
      message:
        parsed.error.issues[0]?.message ?? 'Revisa las coordenadas y el motivo de tu propuesta.',
      data: parsed.error.flatten().fieldErrors,
    })
  }

  const db = useDB(event)
  const [target] = await db
    .select({ id: photos.id, lat: photos.lat, lng: photos.lng })
    .from(photos)
    .where(and(eq(photos.id, photoId), eq(photos.status, 'approved')))
    .limit(1)

  if (!target) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Foto no encontrada',
      message: 'La fotografía no existe o ya no está publicada.',
    })
  }

  if (await isLocationVoteResolved(db, photoId)) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Votación cerrada',
      message: 'La ubicación de esta fotografía ya fue resuelta por votación y no admite más propuestas.',
    })
  }

  const dist = haversineMeters(
    target.lat,
    target.lng,
    parsed.data.proposedLat,
    parsed.data.proposedLng,
  )
  if (dist < 5) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Ubicación idéntica',
      message: 'Mueve el mapa al menos unos metros para proponer un punto distinto al actual.',
    })
  }

  const id = nanoid(12)
  const createdAt = Math.floor(Date.now() / 1000)

  // Regla de 1 voto por foto: si el autor ya había votado otra propuesta abierta de esta foto,
  // movemos su voto automáticamente a la nueva propuesta.
  const prevVotes = await db
    .select({ suggestionId: locationSuggestionVotes.suggestionId })
    .from(locationSuggestionVotes)
    .innerJoin(
      locationSuggestions,
      eq(locationSuggestionVotes.suggestionId, locationSuggestions.id),
    )
    .where(
      and(
        eq(locationSuggestions.photoId, photoId),
        eq(locationSuggestions.status, 'open'),
        eq(locationSuggestionVotes.voterIpHash, ipHash),
      ),
    )

  if (prevVotes.length > 0) {
    const prevIds = prevVotes.map((v) => v.suggestionId)
    await db
      .delete(locationSuggestionVotes)
      .where(
        and(
          inArray(locationSuggestionVotes.suggestionId, prevIds),
          eq(locationSuggestionVotes.voterIpHash, ipHash),
        ),
      )
    await db
      .update(locationSuggestions)
      .set({ votesCount: sql`max(0, ${locationSuggestions.votesCount} - 1)` })
      .where(inArray(locationSuggestions.id, prevIds))
  }

  await db.insert(locationSuggestions).values({
    id,
    photoId,
    proposedLat: parsed.data.proposedLat,
    proposedLng: parsed.data.proposedLng,
    reason: parsed.data.reason,
    proposedAddressHint: parsed.data.proposedAddressHint,
    proposerName: parsed.data.proposerName,
    proposerIpHash: ipHash,
    votesCount: 1,
    status: 'open',
    createdAt,
    resolvedAt: null,
  })

  await db
    .insert(locationSuggestionVotes)
    .values({
      suggestionId: id,
      voterIpHash: ipHash,
      createdAt,
    })
    .onConflictDoNothing()

  setResponseStatus(event, 201)
  return {
    id,
    photoId,
    proposedLat: parsed.data.proposedLat,
    proposedLng: parsed.data.proposedLng,
    reason: parsed.data.reason,
    proposedAddressHint: parsed.data.proposedAddressHint,
    proposerName: parsed.data.proposerName,
    votesCount: 1,
    status: 'open' as const,
    createdAt,
    hasVoted: true,
    message: 'Propuesta publicada. Otros usuarios ya pueden votarla antes de revisarla.',
  }
})
