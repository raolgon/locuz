import { and, desc, eq, inArray } from 'drizzle-orm'
import { locationSuggestions, locationSuggestionVotes, photos } from '../../../database/schema'
import { useDB } from '../../../utils/db'
import { getClientIp, hashIp } from '../../../utils/rate-limit'
import { isLocationVoteResolved } from '../../../utils/history'

export default defineEventHandler(async (event) => {
  const photoId = getRouterParam(event, 'id')
  if (!photoId) {
    throw createError({ statusCode: 400, statusMessage: 'ID requerido' })
  }

  const db = useDB(event)
  const [photo] = await db
    .select({ id: photos.id })
    .from(photos)
    .where(and(eq(photos.id, photoId), eq(photos.status, 'approved')))
    .limit(1)

  if (!photo) {
    throw createError({ statusCode: 404, statusMessage: 'Foto no encontrada' })
  }

  const votingClosed = await isLocationVoteResolved(db, photoId)
  if (votingClosed) {
    setHeader(event, 'Cache-Control', 'no-store')
    return {
      votingClosed: true,
      items: [],
    }
  }

  const rows = await db
    .select({
      id: locationSuggestions.id,
      photoId: locationSuggestions.photoId,
      proposedLat: locationSuggestions.proposedLat,
      proposedLng: locationSuggestions.proposedLng,
      reason: locationSuggestions.reason,
      proposedAddressHint: locationSuggestions.proposedAddressHint,
      proposerName: locationSuggestions.proposerName,
      votesCount: locationSuggestions.votesCount,
      status: locationSuggestions.status,
      createdAt: locationSuggestions.createdAt,
    })
    .from(locationSuggestions)
    .where(and(eq(locationSuggestions.photoId, photoId), eq(locationSuggestions.status, 'open')))
    .orderBy(desc(locationSuggestions.votesCount), desc(locationSuggestions.createdAt))
    .limit(20)

  const votedIds = new Set<string>()
  if (rows.length > 0) {
    const config = useRuntimeConfig(event)
    const ipHash = await hashIp(getClientIp(event), String(config.ipHashSalt || 'locuz-dev'))
    const votes = await db
      .select({ suggestionId: locationSuggestionVotes.suggestionId })
      .from(locationSuggestionVotes)
      .where(
        and(
          eq(locationSuggestionVotes.voterIpHash, ipHash),
          inArray(
            locationSuggestionVotes.suggestionId,
            rows.map((r) => r.id),
          ),
        ),
      )
    for (const v of votes) votedIds.add(v.suggestionId)
  }

  setHeader(event, 'Cache-Control', 'no-store')
  return {
    votingClosed: false,
    items: rows.map((row) => ({
      ...row,
      hasVoted: votedIds.has(row.id),
    })),
  }
})
