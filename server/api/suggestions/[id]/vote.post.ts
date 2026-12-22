import { and, eq, inArray, ne, sql } from 'drizzle-orm'
import { locationSuggestions, locationSuggestionVotes } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { enforceRateLimit, getClientIp, hashIp } from '../../../utils/rate-limit'

// Ventana corta contra spam de clics + límite por hora
const VOTE_RATE_LIMITS = [
  { limit: 6, windowSeconds: 60, label: 'minuto' },
  { limit: 25, windowSeconds: 3600, label: 'hora' },
]

export default defineEventHandler(async (event) => {
  const suggestionId = getRouterParam(event, 'id')
  if (!suggestionId) {
    throw createError({ statusCode: 400, statusMessage: 'ID requerido' })
  }

  const config = useRuntimeConfig(event)
  const ipHash = await hashIp(getClientIp(event), String(config.ipHashSalt || 'locuz-dev'))

  await enforceRateLimit(event, {
    scope: 'location-vote',
    identifierHash: ipHash,
    windows: VOTE_RATE_LIMITS,
  })

  const db = useDB(event)
  const [suggestion] = await db
    .select({
      id: locationSuggestions.id,
      photoId: locationSuggestions.photoId,
      status: locationSuggestions.status,
      votesCount: locationSuggestions.votesCount,
    })
    .from(locationSuggestions)
    .where(eq(locationSuggestions.id, suggestionId))
    .limit(1)

  if (!suggestion || suggestion.status !== 'open') {
    throw createError({
      statusCode: 404,
      statusMessage: 'Propuesta no disponible',
      message: 'Esta propuesta de ubicación ya fue cerrada o no existe.',
    })
  }

  // Buscar votos previos del mismo votante en cualquier propuesta abierta de esta misma foto
  const existingVotesOnPhoto = await db
    .select({
      suggestionId: locationSuggestionVotes.suggestionId,
    })
    .from(locationSuggestionVotes)
    .innerJoin(
      locationSuggestions,
      eq(locationSuggestionVotes.suggestionId, locationSuggestions.id),
    )
    .where(
      and(
        eq(locationSuggestions.photoId, suggestion.photoId),
        eq(locationSuggestions.status, 'open'),
        eq(locationSuggestionVotes.voterIpHash, ipHash),
      ),
    )

  const alreadyVotedTarget = existingVotesOnPhoto.some((v) => v.suggestionId === suggestionId)
  let voted: boolean
  let movedFromId: string | null = null
  let movedFromVotesCount: number | null = null

  if (alreadyVotedTarget) {
    // Retirar voto de esta propuesta
    await db
      .delete(locationSuggestionVotes)
      .where(
        and(
          eq(locationSuggestionVotes.suggestionId, suggestionId),
          eq(locationSuggestionVotes.voterIpHash, ipHash),
        ),
      )
    await db
      .update(locationSuggestions)
      .set({ votesCount: sql`max(0, ${locationSuggestions.votesCount} - 1)` })
      .where(eq(locationSuggestions.id, suggestionId))
    voted = false
  } else {
    // Si ya había votado por otra propuesta de la misma foto, mover el voto quitándolo de la anterior
    const otherVotedIds = existingVotesOnPhoto
      .map((v) => v.suggestionId)
      .filter((id) => id !== suggestionId)

    if (otherVotedIds.length > 0) {
      await db
        .delete(locationSuggestionVotes)
        .where(
          and(
            inArray(locationSuggestionVotes.suggestionId, otherVotedIds),
            eq(locationSuggestionVotes.voterIpHash, ipHash),
          ),
        )
      await db
        .update(locationSuggestions)
        .set({ votesCount: sql`max(0, ${locationSuggestions.votesCount} - 1)` })
        .where(
          and(
            inArray(locationSuggestions.id, otherVotedIds),
            ne(locationSuggestions.id, suggestionId),
          ),
        )

      movedFromId = otherVotedIds[0] ?? null
      if (movedFromId) {
        const [prevRow] = await db
          .select({ votesCount: locationSuggestions.votesCount })
          .from(locationSuggestions)
          .where(eq(locationSuggestions.id, movedFromId))
          .limit(1)
        movedFromVotesCount = Number(prevRow?.votesCount ?? 0)
      }
    }

    const nowSec = Math.floor(Date.now() / 1000)
    await db
      .insert(locationSuggestionVotes)
      .values({
        suggestionId,
        voterIpHash: ipHash,
        createdAt: nowSec,
      })
      .onConflictDoNothing()
    await db
      .update(locationSuggestions)
      .set({ votesCount: sql`${locationSuggestions.votesCount} + 1` })
      .where(eq(locationSuggestions.id, suggestionId))
    voted = true
  }

  const [updated] = await db
    .select({ votesCount: locationSuggestions.votesCount })
    .from(locationSuggestions)
    .where(eq(locationSuggestions.id, suggestionId))
    .limit(1)

  return {
    id: suggestionId,
    voted,
    votesCount: Number(updated?.votesCount ?? suggestion.votesCount),
    movedFromId,
    movedFromVotesCount,
  }
})
